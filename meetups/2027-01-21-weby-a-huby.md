---
title: "Weby, huby a logická struktura"
short-title: "Weby, huby a logická struktura"
title-en: "Sites, hubs and logical structure"
summary: "Meet-up 1: how to lay out SharePoint so that it is not a maze three years from now – sites, hubs, navigation and a flat structure"
meetup: 1
date: 2027-01-21
lang: cs
tags: [information-architecture, hub-sites, navigation]
last-reviewed: 2026-12-22
---

# Weby, huby a logická struktura

> **Bottom line.** How to lay out SharePoint so that it is not a maze three years from now: team and communication sites, hubs and their navigation, a flat structure versus subsites. The talk is in Czech; most of the reading below is in English.
>
> **Ve zkratce.** Jak rozvrhnout SharePoint, aby za tři roky nebyl bludiště: týmové a komunikační weby, huby a jejich navigace, plochá struktura proti podwebům a stěhování do nové kostry.

**SharePoint v pět**, setkání č. 1: čtvrtek 21. 1. 2027, 17:00–19:00, Hybešova 985/30, Brno, nebo online přes Microsoft Teams.

[Přihlásit se](https://easyportal365.cz/sharepoint-v-pet/#prihlaska) · [Přidat do kalendáře (.ics)](https://easyportal365.cz/kalendar/sharepoint-v-pet-2027-01-21-cs.ics)

## O čem budeme mluvit

- Týmový, nebo komunikační web – a kdy který použít
- Huby: přidružení, společná navigace a co hub (ne)dělá s oprávněními
- Plochá struktura proti hierarchii podwebů
- Plánování: od informační architektury k seznamu webů
- Migrace ze staré struktury krok za krokem

## Přečtěte si předem

- [ ] [JoinHubSite silently moves a site that already belongs to another hub](../gotchas/rest-api/joinhubsite-moves-site-between-hubs.md) – Web, který už patří do jiného hubu, se přepojí bez varování.
- [ ] [Links posted to `topnavigationbar` never appear on a communication site — the horizontal menu renders QuickLaunch](../gotchas/rest-api/topnavigationbar-is-not-rendered-on-a-communication-site.md) – Komunikační web kreslí vodorovné menu z QuickLaunch, ne z horního panelu odkazů.
- [ ] [Kapitola 03 – SharePoint Online a informační architektura](../course/03-informacni-architektura.md) – Kapitola z kurzu pro správce, česky.

## Vyzkoušejte u sebe

Skripty jen čtou. Projděte si je, pusťte je na svém tenantu a přineste si výsledek i dotaz k němu.

| Skript | Co ukáže |
|---|---|
| [Get-HubSiteStructure.ps1](../scripts/reporting/Get-HubSiteStructure.ps1) | huby, jejich přidružené weby a weby, které do žádného hubu nepatří |
| [Get-InactiveSitesReport.ps1](../scripts/reporting/Get-InactiveSitesReport.ps1) | weby, na které už dlouho nikdo nesáhl |

## Po setkání

Sem přibude prezentace, ukázky, které zazněly, a otázky ze sálu i z Teams s odpověďmi.
