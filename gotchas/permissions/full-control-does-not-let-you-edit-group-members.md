---
title: "Full Control on the site does not let you change the members of a SharePoint group – only the group's owner can"
short-title: Full Control does not let you edit group members
summary: "Adding a user to a SharePoint group returns 403 for a caller with Full Control on the web unless they are the group's owner or a site collection admin; a group created by a script or an app is owned by whoever ran it first, so check `CanCurrentUserEditMembership` and set the owner to a group – with a CSOM ProcessQuery call that works from the browser"
tags: [permissions, site-groups, rest-api, csom, provisioning]
applies-to: SharePoint Online
last-reviewed: 2026-12-31
---

# Full Control on the site does not let you change the members of a SharePoint group – only the group's owner can

> **Bottom line.** Membership of a SharePoint group is controlled by the group's **owner**, not by permission levels on the web. A group created over REST is owned by the account that created it. When that person leaves or is simply not around, a colleague with Full Control gets 403. Set the owner to a group right after you create the role group, and read `CanCurrentUserEditMembership` before you offer an "Add" button.
>
> **Ve zkratce.** Členy skupiny SharePointu mění její **vlastník**, úroveň oprávnění na webu na to nestačí. Skupinu založenou přes REST vlastní účet, který ji založil. Když ten člověk odejde nebo není po ruce, kolega s Úplným řízením dostane 403. Vlastníkem proto hned po založení nastav skupinu a před zobrazením tlačítka „Přidat“ si přečti `CanCurrentUserEditMembership`.

## Symptom

```
POST /_api/web/sitegroups(29)/users   { "LoginName": "i:0#.f|membership|user@contoso.com" }
→ 403      // caller has Full Control on the web through another group
→ 201      // same caller, after joining the group that owns group 29
```

The app says "you are an administrator", yet the role screen fails for everyone except the person who first opened the app.

## Cause

Who may edit the members: the group's owner (a user, or the members of the owning group) and site collection admins. A group can also be set so that its own members may edit the membership (`AllowMembersEditMembership`: `true` on the default Members group of the site we checked, `false` on every group created over REST). A web-level Full Control assignment is not part of that rule: Full Control lets you *create* groups and assign permissions, which is why the 403 is surprising.

```
GET /_api/web/sitegroups?$select=Id,Title,OwnerTitle,CanCurrentUserEditMembership,Owner/Id,Owner/PrincipalType&$expand=Owner
→ { "Id": 29, "OwnerTitle": "Jane Doe", "CanCurrentUserEditMembership": false, "Owner": { "Id": 11, "PrincipalType": 1 } }
```

`PrincipalType: 1` means a single person owns the group – that is the state to look for.

## Fix

Make a group the owner. This CSOM request works from the browser with a normal signed-in session; it sets group `OWNER_ID` as the owner of group `GROUP_ID`:

```xml
POST <web>/_vti_bin/client.svc/ProcessQuery        Content-Type: text/xml, X-RequestDigest: <digest from /_api/contextinfo>

<Request xmlns="http://schemas.microsoft.com/sharepoint/clientquery/2009" SchemaVersion="15.0.0.0" LibraryVersion="16.0.0.0" ApplicationName="app">
  <Actions>
    <SetProperty Id="20" ObjectPathId="2" Name="Owner"><Parameter ObjectPathId="3" /></SetProperty>
    <Method Name="Update" Id="21" ObjectPathId="2" />
  </Actions>
  <ObjectPaths>
    <StaticProperty Id="10" TypeId="{3747adcd-a3c3-41b9-bfab-4a64dd2f1e0a}" Name="Current" />
    <Property Id="11" ParentId="10" Name="Web" />
    <Property Id="12" ParentId="11" Name="SiteGroups" />
    <Method Id="2" ParentId="12" Name="GetById"><Parameters><Parameter Type="Int32">GROUP_ID</Parameter></Parameters></Method>
    <Method Id="3" ParentId="12" Name="GetById"><Parameters><Parameter Type="Int32">OWNER_ID</Parameter></Parameters></Method>
  </ObjectPaths>
</Request>
```

- `ProcessQuery` can return HTTP 200 with an error inside the body. Read `Owner/Id` again and trust only that.
- For existing groups, run the repair when somebody who may manage the group opens the app, and keep retrying until the re-read owner matches. We ran it as a site collection admin; other callers were not tested.
- **Whoever owns a group can add themselves to it.** Do not let app administrators own a group that opens something they should not see, such as finance data. Give that one to the site's Owners group.
- **Never let an empty group own anything, including itself.** On a new site a self-owned "App Admins" group with no members is locked: a site owner with Full Control cannot add the first admin, only a site collection admin can. Keep the site's Owners group as the owner until the first admin exists.
- Do whatever only the owner may do (for example turning off `OnlyAllowMembersViewMembership`) before you hand the group over. The account that created it loses that right: a `MERGE` on the group returns 403 for a non-owner even with Full Control (measured on three sites).
- When the current user cannot edit a group, say who can. Read the members of the owning group and show their names instead of a button that ends in 403.

## Related

- [IsSiteAdmin is not "site owner"](issiteadmin-is-not-site-owner.md)
- [`HasUniqueRoleAssignments` proves the break, not the hardening](unique-role-assignments-is-not-proof-of-hardening.md)
