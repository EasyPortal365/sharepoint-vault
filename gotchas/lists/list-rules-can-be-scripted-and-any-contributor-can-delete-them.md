---
title: List rules can be scripted with CreateRuleEx — and anyone with Contribute can delete yours
short-title: List rules — scripting, limits and who can delete them
summary: The payloads for `CreateRuleEx`, `GetAllRules` and `DeleteRule`, with what was measured – the person who made the change is notified too, a recipient without access silently gets nothing, scripted changes fire rules, and Contribute is enough to delete someone else's rule
tags: [lists, rules, notifications, rest-api, permissions]
applies-to: SharePoint Online
last-reviewed: 2026-12-25
---

# List rules can be scripted with CreateRuleEx — and anyone with Contribute can delete yours

> **Bottom line.** The rules you build under **Rules** on a list ("when a new item is created, send an email to *Assigned to*") are plain REST calls, so you can deploy them by script. Before you rely on them, know three things: they also notify the person who made the change, a recipient who cannot open the item gets nothing and nobody is told, and every user with Contribute on the list can delete a rule somebody else created.
>
> **Ve zkratce.** Pravidla seznamu („když vznikne nová položka, pošli e-mail osobě ze sloupce *Řešitel*“) jsou obyčejná volání REST, takže je jde nasadit skriptem. Než na ně spolehnete, počítejte se třemi věcmi: upozornění přijde i tomu, kdo změnu sám udělal, příjemce bez přístupu k položce nedostane nic a nikdo se to nedozví, a každý s právem Přispívat na seznamu smaže i cizí pravidlo.

## Symptom

You replace classic alerts or a small Power Automate flow with list rules and need the same three rules on several lists. The dialog has no export, and the help pages we found describe only the dialog. Or the rules already run and somebody asks why one person never gets an email, or where a rule has gone.

## Where the dialog is

In December 2026 the command bar on our tenant shows **Integrate → Rules**. Older guides say **Automate → Rules**. The **Workflows** button next to it builds Power Automate workflows, not list rules.

## The calls

All are `POST` with an `X-RequestDigest` header and `application/json;odata=nometadata` for both `Accept` and `Content-Type`.

```js
const list = "https://contoso.sharepoint.com/sites/projects/_api/web/GetList('/sites/projects/Lists/Tasks')";
const kv = (Key, Value) => ({ Key, Value, ValueType: 'String' });
const personColumn = (internal, display) => kv('NotificationReceivers', JSON.stringify([
  { name: '', email: '', userId: '', rawData: { columnInternal: internal, columnDisplay: display } }
]));

// POST list + '/CreateRuleEx()'

// 1. New item -> the person in a column
{ title: 'New item', condition: 'true', triggerType: 0,
  action: { ActionType: 0, ActionParams: [ personColumn('AssignedTo', 'Assigned to') ] } }

// 2. The person column changes -> the new person
{ title: 'Reassigned', condition: '[$AssignedTo.HasChanged]', triggerType: 3,
  action: { ActionType: 0, ActionParams: [
    personColumn('AssignedTo', 'Assigned to'), kv('ModifiedFieldInternalName', 'AssignedTo') ] } }

// 3. Status changes to a value -> whoever created the item
{ title: 'Done', condition: "[$Status.NewValue] == 'Done'", triggerType: 3,
  action: { ActionType: 0, ActionParams: [
    personColumn('Author', 'Created By'), kv('ModifiedFieldInternalName', 'Status') ] } }
```

An optional custom text is one more parameter. Its value is an expression, so literal text needs its own quotes: `kv('CustomMessage', "'New task: ' + toString([$Title])")`.

```
POST …/GetAllRules()   { "includeQuicksteps": false, "includeAutomaticRules": true }
POST …/DeleteRule()    { "ruleId": "<guid>", "triggerType": 0 }
```

`triggerType` is `0` for a new item and `3` for a modified one; when deleting, pass the value the rule was created with. List the rules before you create them: nothing in the calls stops you from creating the same rule twice, and then every email arrives twice.

`UpdateRuleEx` with `status: 0` returned 200 but `GetAllRules` still reported the rule as active. To pause a rule by script, delete it and create it again.

## What was measured

One tenant, December 2026, a temporary list, emails read from a real mailbox.

| Question | Result |
|---|---|
| Delivery time | about 7 to 70 seconds after the change |
| Sender | `no-reply@sharepointonline.com`, display name *SharePoint Online* |
| Content | who changed what, the custom text, and a link to the item in the SharePoint form |
| Is the person who made the change notified? | **Yes**, for all three rules |
| Do items written through REST fire rules? | **Yes**, for all three rules; a new item saved in the form was checked too |
| Does an unrelated edit fire the status rule? | No |
| Does an item *created* as Done fire the status rule? | Not measured; the rule is of the "modified" type, so do not count on it |
| Recipient with Read | gets the email |
| Recipient without access to the item | **gets nothing**, and no error appears anywhere we looked |
| Recipient account without a mailbox | nothing, and no trace of a message in Exchange message trace |
| @mention in a comment, from the form or through REST | email in under a minute, the link carries the id of that comment |

## Permissions

- **Contribute on the list is enough** to create a rule. With Read, both `CreateRuleEx` and `GetAllRules` return 403.
- **Contribute is also enough to delete someone else's rule.** The call returned 200 and the owner's rule was gone. A rule is a convenience, not a control you can rely on for an audit or a deadline.
- **A rule keeps running after its author loses access.** Reducing the author to Read did not stop it, and neither did removing the author from the list (the author kept Read on the one test item, so that the email could still reach them). What happens when the account itself is deleted was not tested.

## Before a bulk import

Scripted writes fire rules, so importing 300 tasks sends up to 300 emails. Delete the rules first, and wait a few minutes after the import before creating them again: a rule created 43 seconds *after* an item still sent an email for that item, so rules appear to be evaluated when the change is processed, not when it is made.

If a script creates the items, *Created By* is the script's account, and that is who a "notify the creator" rule writes to. Use a separate person column for the requester.

## Related

- [Client-written identity needs the server's Author](client-written-identity-needs-the-server-author.md)
- [Item-level permissions defaults on provisioned lists](item-level-permissions-defaults-on-provisioned-lists.md)
