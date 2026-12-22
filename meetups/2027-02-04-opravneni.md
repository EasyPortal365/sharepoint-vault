---
title: "Oprávnění v SharePointu Online"
short-title: "Oprávnění v SharePointu Online"
title-en: "Permissions in SharePoint Online"
summary: "Meet-up 2: where permissions are inherited and where they are not, what sharing links really do, and how to find out who can see what"
meetup: 2
date: 2027-02-04
lang: cs
tags: [permissions, sharing, groups]
last-reviewed: 2026-12-22
---

# Oprávnění v SharePointu Online

> **Bottom line.** Where permissions are inherited and where they are not, how Microsoft 365 groups and SharePoint groups relate, what sharing links really do, and how to find out who can see what. The talk is in Czech; most of the reading below is in English.
>
> **Ve zkratce.** Kde se oprávnění dědí a kde ne, jak spolu souvisí skupiny Microsoft 365 a skupiny SharePointu, co doopravdy dělají odkazy pro sdílení a jak zjistit, kdo co vidí.

**SharePoint v pět**, setkání č. 2: čtvrtek 4. 2. 2027, 17:00–19:00, Hybešova 985/30, Brno, nebo online přes Microsoft Teams.

[Přihlásit se](https://easyportal365.cz/sharepoint-v-pet/#prihlaska) · [Přidat do kalendáře (.ics)](https://easyportal365.cz/kalendar/sharepoint-v-pet-2027-02-04-cs.ics)

## O čem budeme mluvit

- Dědičnost a její přerušení – a proč ji nepřerušovat zbytečně
- Skupiny Microsoft 365, skupiny SharePointu a jejich role
- Odkazy pro sdílení: kdokoli, lidé v organizaci, konkrétní lidé
- Hosté a externí sdílení na úrovni tenantu a webu
- Jak zjistit, kdo co vidí, a jak udělat pořádek

## Přečtěte si předem

- [ ] [A Contribute member can open a protected library to the whole company with a sharing link — set MembersCanShare to false before the first file](../gotchas/permissions/contribute-sharing-link-bypasses-broken-inheritance.md) – Úroveň Přispívat stačí k odkazu pro celou firmu.
- [ ] [A group created after inheritance was broken never reaches that library](../gotchas/permissions/groups-created-later-miss-broken-inheritance.md) – Skupina přidaná později se do knihovny s vlastními oprávněními nedostane.
- [ ] [Limited Access cannot be granted — the API returns 200 and does nothing](../gotchas/permissions/limited-access-cannot-be-granted.md) – API odpoví 200 a neudělá nic.
- [ ] [Kapitola 05 – Řízení a správa oprávnění](../course/05-rizeni-opravneni.md) – Kapitola z kurzu pro správce, česky.

## Vyzkoušejte u sebe

Skripty jen čtou. Projděte si je, pusťte je na svém tenantu a přineste si výsledek i dotaz k němu.

| Skript | Co ukáže |
|---|---|
| [Get-UniquePermissionsReport.ps1](../scripts/permissions/Get-UniquePermissionsReport.ps1) | kde je porušené dědění |
| [Get-EveryoneClaimReport.ps1](../scripts/permissions/Get-EveryoneClaimReport.ps1) | kde mají přístup Everyone a Everyone except external users |
| [Get-SharingLinksReport.ps1](../scripts/permissions/Get-SharingLinksReport.ps1) | odkazy pro sdílení a kdo v nich je |

## Po setkání

Sem přibude prezentace, ukázky, které zazněly, a otázky ze sálu i z Teams s odpověďmi.
