<#
.SYNOPSIS
    Finds files whose path or name is close to (or past) the length limits
    of File Explorer, Office desktop apps and SharePoint itself.

.DESCRIPTION
    The limit people hit first is on their own computer, not in SharePoint:

      260  File Explorer and Office desktop apps, full local path. Files
           past it do not open in Word or Excel and cannot be renamed in
           Explorer. The Windows long path policy does not help, neither of
           them uses it.
      400  SharePoint and OneDrive in the cloud, whole path with file name.
      520  OneDrive sync, full local path (root folder up to 120 + 400).
      255  A single file or folder name.

    Source: https://support.microsoft.com/onedrive/what-are-file-path-length-limits

    So a file can work in the browser, even sync, and still not open in
    Word. The script cannot see the local path. It measures the URL, which
    is a usable stand-in: "C:\Users\<name>\<organization>\<site> - <library>\"
    replaces "https://<tenant>.sharepoint.com/sites/<site>/<library>/" and
    both are often of similar length. A long organization name or a deep
    OneDrive shortcut makes the local path longer.

    The report also flags the characters that survive in SharePoint but
    break sync clients and downstream tools: leading/trailing spaces, a
    trailing dot, and the ~ # % & * : < > ? / \ { | } set.

    READ-ONLY: this script renames nothing.

    Deep-scan note: the CAML query walks folders recursively, so the path
    length is measured on the real, current path - not on a search index
    that may be days old and may have missed the freshly created deep
    folder somebody just made.

    Module note: uses PnP.PowerShell - the official SharePoint Online
    Management Shell cannot reach library content.

.PARAMETER SiteUrl
    One or more full site URLs to scan.

.PARAMETER ClientId
    Client ID of your own Entra ID app registration used by PnP.PowerShell.
    https://pnp.github.io/powershell/articles/registerapplication.html

.PARAMETER WarnAtPathLength
    Report files whose full URL reaches this length. Default 240, just
    under the 260 characters File Explorer and Office can handle.
    Use 350 if you only care about the 400 character limit of SharePoint.

.PARAMETER WarnAtNameLength
    Report files whose name reaches this length. Default 200 (limit 255).

.PARAMETER OutputPath
    CSV file to create. Defaults to a timestamped file in the current directory.

.EXAMPLE
    .\Get-LongFileUrlReport.ps1 -SiteUrl https://contoso.sharepoint.com/sites/projects -ClientId 00000000-0000-0000-0000-000000000000

    Scanning https://contoso.sharepoint.com/sites/projects ...
      Documents (842 items) ...
      Site Pages (7 items) ...

    Done. 15 problem file(s) written to .\LongFileUrls_20260729-143912.csv

    Ten longest:

    UrlLength NameLength FileName
    --------- ---------- --------
          121         43 Novinkovy-hub--prehled-na-jednom-miste.aspx
          109         30 __rectSitelogo__Contoso.svg

.EXAMPLE
    .\Get-LongFileUrlReport.ps1 -SiteUrl https://contoso.sharepoint.com/sites/archive -ClientId 00000000-0000-0000-0000-000000000000 -WarnAtPathLength 350

.NOTES
    Requires : PnP.PowerShell 2.x or newer (Install-Module PnP.PowerShell)
    Auth     : Interactive (browser) sign-in per site.
    Samples  : scripts/sample-outputs.md - what this prints, from a real run
    Source   : https://github.com/EasyPortal365/sharepoint-vault
#>
#Requires -Modules PnP.PowerShell

[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string[]]$SiteUrl,

    [Parameter(Mandatory = $true)]
    [string]$ClientId,

    [ValidateRange(50, 400)]
    [int]$WarnAtPathLength = 240,

    [ValidateRange(20, 255)]
    [int]$WarnAtNameLength = 200,

    [string]$OutputPath = ".\LongFileUrls_$(Get-Date -Format 'yyyyMMdd-HHmmss').csv"
)

$ErrorActionPreference = 'Stop'
$report = New-Object System.Collections.Generic.List[object]

$caml = @'
<View Scope="RecursiveAll">
  <Query></Query>
  <ViewFields>
    <FieldRef Name="FileLeafRef" />
    <FieldRef Name="FileRef" />
    <FieldRef Name="Modified" />
    <FieldRef Name="Editor" />
  </ViewFields>
  <RowLimit Paged="TRUE">2000</RowLimit>
</View>
'@

# Characters SharePoint tolerates but sync clients and shells do not.
$troublePattern = '[~#%&*:<>?/\\{|}"]'

foreach ($url in $SiteUrl) {
    Write-Host "Scanning $url ..." -ForegroundColor Cyan

    try {
        Connect-PnPOnline -Url $url -Interactive -ClientId $ClientId
        $web = Get-PnPWeb -Includes Url
        $host_ = ([uri]$web.Url).GetLeftPart([System.UriPartial]::Authority)

        $libraries = @(Get-PnPList -Includes Hidden, BaseType, ItemCount |
            Where-Object { -not $_.Hidden -and $_.BaseType -eq 'DocumentLibrary' })

        foreach ($lib in $libraries) {
            if ($lib.ItemCount -eq 0) { continue }
            Write-Host ("  {0} ({1:N0} items) ..." -f $lib.Title, $lib.ItemCount)

            $items = @(Get-PnPListItem -List $lib -Query $caml -PageSize 2000)

            foreach ($item in $items) {
                $name    = [string]$item['FileLeafRef']
                $fileRef = [string]$item['FileRef']
                if (-not $fileRef) { continue }

                $fullUrl = $host_ + $fileRef
                $badChars = [regex]::Matches($name, $troublePattern) | ForEach-Object { $_.Value }
                $edgeIssue = ($name -ne $name.Trim()) -or $name.EndsWith('.')

                $tooLong = ($fullUrl.Length -ge $WarnAtPathLength) -or ($name.Length -ge $WarnAtNameLength)
                if (-not $tooLong -and -not $badChars -and -not $edgeIssue) { continue }

                $report.Add([pscustomobject]@{
                    SiteUrl        = $url
                    Library        = $lib.Title
                    FileName       = $name
                    NameLength     = $name.Length
                    FullUrl        = $fullUrl
                    UrlLength      = $fullUrl.Length
                    PastDesktopLimit = ($fullUrl.Length -ge 260)
                    PastHardLimit  = ($fullUrl.Length -ge 400)
                    ProblemChars   = (($badChars | Select-Object -Unique) -join ' ')
                    LeadingTrailing = $edgeIssue
                    Modified       = $item['Modified']
                })
            }
        }
    }
    catch {
        Write-Warning "Failed to scan ${url}: $($_.Exception.Message)"
    }
}

Write-Host ''
if ($report.Count -gt 0) {
    $report | Sort-Object UrlLength -Descending | Export-Csv -Path $OutputPath -NoTypeInformation -Encoding UTF8
    Write-Host ("Done. {0} problem file(s) written to {1}" -f $report.Count, (Resolve-Path $OutputPath)) -ForegroundColor Green

    $desktop = @($report | Where-Object { $_.PastDesktopLimit })
    if ($desktop.Count -gt 0) {
        Write-Host ("{0} file(s) reach 260 characters - once synced, expect trouble in File Explorer and Office desktop apps." -f $desktop.Count) -ForegroundColor Yellow
    }
    $critical = @($report | Where-Object { $_.PastHardLimit })
    if ($critical.Count -gt 0) {
        Write-Host ("{0} file(s) reach 400 characters - the limit of SharePoint itself." -f $critical.Count) -ForegroundColor Red
    }

    Write-Host ''
    Write-Host 'Ten longest:' -ForegroundColor Cyan
    $report | Sort-Object UrlLength -Descending | Select-Object -First 10 |
        Format-Table UrlLength, NameLength, FileName -AutoSize
}
else {
    Write-Host 'Done. No file is near the length limits.' -ForegroundColor Green
}

try { Disconnect-PnPOnline } catch { }
