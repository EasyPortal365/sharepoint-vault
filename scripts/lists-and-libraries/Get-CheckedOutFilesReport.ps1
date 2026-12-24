<#
.SYNOPSIS
    Finds files left checked out - including the ones that were never checked
    in and are therefore invisible to everybody except the person who
    uploaded them.

.DESCRIPTION
    A file checked out to somebody who then went on holiday is a support
    ticket waiting to happen: colleagues cannot edit it, and a file that was
    uploaded but never checked in (a library with Require Check Out on) is
    not merely locked - it does not appear in the library for anyone else at
    all. Search does not index it, workflows skip it, and the uploader has
    long forgotten about it.

    This script asks each library two questions. A CAML filter on
    CheckoutUser finds the checked-out files, server-side. That query leaves
    out other people's never-checked-in files, even for a site collection
    administrator, so List.GetCheckedOutFiles() supplies those.

    READ-ONLY: nothing is checked in or discarded. Forcing a check-in
    (Set-PnPFileCheckedIn) destroys or publishes somebody's unsaved work, so
    it deliberately stays a human decision.

    For other people's never-checked-in files SharePoint gives only the path
    and the person. Modified, DaysCheckedOut and Version stay empty, and
    MinDaysCheckedOut does not leave these files out, because their age is
    unknown. How to take such files over: gotchas/permissions/
    never-checked-in-files-need-two-permissions-to-take-over.md

    Module note: uses PnP.PowerShell - the official SharePoint Online
    Management Shell cannot reach list content.

.PARAMETER SiteUrl
    One or more full site URLs to scan.

.PARAMETER ClientId
    Client ID of your own Entra ID app registration used by PnP.PowerShell.
    https://pnp.github.io/powershell/articles/registerapplication.html

.PARAMETER MinDaysCheckedOut
    Only report files checked out for at least this many days. Default 0 (all).
    Files of unknown age are always reported.

.PARAMETER OutputPath
    CSV file to create. Defaults to a timestamped file in the current directory.

.EXAMPLE
    .\Get-CheckedOutFilesReport.ps1 -SiteUrl https://contoso.sharepoint.com/sites/projects -ClientId 00000000-0000-0000-0000-000000000000

    Scanning https://contoso.sharepoint.com/sites/projects ...
      Documents: 3 checked-out file(s)

    Done. 3 row(s) written to .\CheckedOutFiles_20260729-143912.csv
    1 file(s) have no checked-in version - nobody but the uploader can see them.

    CSV columns, and a row:
    SiteUrl,Library,FileName,FilePath,CheckedOutTo,Modified,DaysCheckedOut,Version,NeverCheckedIn
    .../sites/projects,Documents,Tender draft.docx,/sites/projects/Shared
    Documents/Tender draft.docx,Megan Bowen,2026-02-11 16:03:41,168,0.1,True

.EXAMPLE
    .\Get-CheckedOutFilesReport.ps1 -SiteUrl (Get-Content .\sites.txt) -ClientId 00000000-0000-0000-0000-000000000000 -MinDaysCheckedOut 30

.NOTES
    Requires : PnP.PowerShell 2.x or newer (Install-Module PnP.PowerShell)
    Auth     : Interactive (browser) sign-in per site. Run it as a
               site owner; with fewer permissions the report can look
               deceptively clean.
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

    [ValidateRange(0, 100000)]
    [int]$MinDaysCheckedOut = 0,

    [string]$OutputPath = ".\CheckedOutFiles_$(Get-Date -Format 'yyyyMMdd-HHmmss').csv"
)

$ErrorActionPreference = 'Stop'
$report = New-Object System.Collections.Generic.List[object]

$caml = @'
<View Scope="RecursiveAll">
  <Query>
    <Where><IsNotNull><FieldRef Name="CheckoutUser" /></IsNotNull></Where>
  </Query>
  <ViewFields>
    <FieldRef Name="FileLeafRef" />
    <FieldRef Name="FileRef" />
    <FieldRef Name="CheckoutUser" />
    <FieldRef Name="Modified" />
    <FieldRef Name="Editor" />
    <FieldRef Name="_UIVersionString" />
  </ViewFields>
  <RowLimit Paged="TRUE">500</RowLimit>
</View>
'@

foreach ($url in $SiteUrl) {
    Write-Host "Scanning $url ..." -ForegroundColor Cyan

    try {
        Connect-PnPOnline -Url $url -Interactive -ClientId $ClientId

        $ctx = Get-PnPContext
        $webPath = (Get-PnPWeb -Includes ServerRelativeUrl).ServerRelativeUrl.TrimEnd('/')

        $libraries = @(Get-PnPList -Includes Hidden, BaseType, ItemCount |
            Where-Object { -not $_.Hidden -and $_.BaseType -eq 'DocumentLibrary' })

        foreach ($lib in $libraries) {
            if ($lib.ItemCount -eq 0) { continue }

            # Files that were never checked in. SharePoint keeps them in a list
            # of their own - the one behind "Manage files which have no checked
            # in version". The query below does not return other people's.
            $never = @{}
            $neverKnown = $true
            try {
                $orphans = $lib.GetCheckedOutFiles()
                $ctx.Load($orphans)
                Invoke-PnPQuery
                foreach ($o in $orphans) { $ctx.Load($o.CheckedOutBy) }
                if ($orphans.Count -gt 0) { Invoke-PnPQuery }
                foreach ($o in $orphans) {
                    $path = $o.ServerRelativePath.DecodedUrl
                    # The path comes back with the site path in it twice.
                    if ($path.StartsWith("$webPath$webPath/", [StringComparison]::OrdinalIgnoreCase)) {
                        $path = $path.Substring($webPath.Length)
                    }
                    $never[$path] = $o.CheckedOutBy.Title
                }
            }
            catch {
                $neverKnown = $false
                Write-Warning ("{0} / {1}: could not list never-checked-in files - {2}" -f $url, $lib.Title, $_.Exception.Message)
                $report.Add([pscustomobject]@{
                    SiteUrl = $url; Library = $lib.Title; FileName = '(never-checked-in files not read)'
                    FilePath = ''; CheckedOutTo = ''; Modified = ''; DaysCheckedOut = ''
                    Version = ''; NeverCheckedIn = ''
                })
            }

            $items = @()
            try {
                $items = @(Get-PnPListItem -List $lib -Query $caml -PageSize 500)
            }
            catch {
                # A failed read is not "no checked-out files" - say so.
                Write-Warning ("{0} / {1}: read failed - {2}" -f $url, $lib.Title, $_.Exception.Message)
                $report.Add([pscustomobject]@{
                    SiteUrl = $url; Library = $lib.Title; FileName = '(read failed)'
                    FilePath = ''; CheckedOutTo = ''; Modified = ''; DaysCheckedOut = ''
                    Version = ''; NeverCheckedIn = ''
                })
                continue
            }

            foreach ($item in $items) {
                $filePath = [string]$item['FileRef']
                $isNever = if ($neverKnown) { $never.ContainsKey($filePath) } else { '' }
                $never.Remove($filePath)

                $modified = [datetime]$item['Modified']
                $days = [int]((Get-Date) - $modified).TotalDays
                if ($days -lt $MinDaysCheckedOut) { continue }

                $checkoutUser = ''
                if ($item['CheckoutUser']) { $checkoutUser = $item['CheckoutUser'].LookupValue }

                $version = [string]$item['_UIVersionString']

                $report.Add([pscustomobject]@{
                    SiteUrl        = $url
                    Library        = $lib.Title
                    FileName       = $item['FileLeafRef']
                    FilePath       = $filePath
                    CheckedOutTo   = $checkoutUser
                    Modified       = $modified
                    DaysCheckedOut = $days
                    Version        = $version
                    # Not derived from the version number: a library with major
                    # versions only calls a never-checked-in file 1.0.
                    NeverCheckedIn = $isNever
                })
            }

            # What is left are other people's files the query could not see.
            # Their age is unknown, so MinDaysCheckedOut does not drop them.
            foreach ($path in ($never.Keys | Sort-Object)) {
                $report.Add([pscustomobject]@{
                    SiteUrl        = $url
                    Library        = $lib.Title
                    FileName       = ($path -split '/')[-1]
                    FilePath       = $path
                    CheckedOutTo   = $never[$path]
                    Modified       = ''
                    DaysCheckedOut = ''
                    Version        = ''
                    NeverCheckedIn = $true
                })
            }

            $found = @($report | Where-Object { $_.SiteUrl -eq $url -and $_.Library -eq $lib.Title -and $_.FilePath })
            if ($found.Count -gt 0) {
                Write-Host ("  {0}: {1} checked-out file(s)" -f $lib.Title, $found.Count) -ForegroundColor Yellow
            }
        }
    }
    catch {
        Write-Warning "Failed to scan ${url}: $($_.Exception.Message)"
    }
}

Write-Host ''
if ($report.Count -gt 0) {
    $report | Export-Csv -Path $OutputPath -NoTypeInformation -Encoding UTF8
    Write-Host ("Done. {0} row(s) written to {1}" -f $report.Count, (Resolve-Path $OutputPath)) -ForegroundColor Green

    $invisible = @($report | Where-Object { $_.NeverCheckedIn -eq $true })
    if ($invisible.Count -gt 0) {
        Write-Host ("{0} file(s) have no checked-in version - nobody but the uploader can see them." -f $invisible.Count) -ForegroundColor Red
    }
}
else {
    Write-Host 'Done. No checked-out files found.' -ForegroundColor Green
}

try { Disconnect-PnPOnline } catch { }
