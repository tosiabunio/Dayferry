# Dayferry

**Osobisty planer na własnym serwerze, dostępny na komputerze i telefonie.**

[Uruchomienie](#uruchomienie) · [Własny serwer](docs/deployment.md) · [Przewodnik po angielsku](docs/guide.md) · [English](README.md)

Każdy dzień ma swoją kolumnę. Przeciągnij zadanie na piątek albo zostaw je
na dzisiaj. Jeśli go nie skończysz, Dayferry automatycznie przeniesie je na
kolejny dzień. Pod kalendarzem jest miejsce na listę zakupów, książki i pomysły
bez ustalonego terminu.

![Jasny motyw Dayferry z pięcioma dniami, urodzinami Niny, cyklicznym szkicowaniem i trzema listami bez daty](docs/dayferry-pl.png)

## Uruchomienie

Przygotuj **Node.js z serii 22 w wersji co najmniej 22.18** oraz npm.
Lokalna wersja zapisuje dane w bazie SQLite i działa bez konta Google.

```sh
git clone https://github.com/tosiabunio/Dayferry.git
cd Dayferry
npm ci
cp .env.example .env
npm run dev
```

Otwórz [localhost:5173](http://localhost:5173), wybierz **Polski** i kliknij
**Zaloguj się do wersji testowej**. Klawisz **N** dodaje zadanie na dziś,
**T** wraca do dzisiejszego dnia, a **?** wyświetla skróty klawiszowe.
Logowania testowego używaj tylko na swoim komputerze.

**Chcesz korzystać z własnego serwera?** [Poradnik instalacji](docs/deployment.md)
opisuje dwa warianty. Możesz użyć Docker Compose z automatycznym HTTPS albo
hostingu kontenerów. W obu przypadkach dane pozostają na trwałym wolumenie,
a przez Google zalogujesz się tylko z wybranego konta.

## Zaplanuj tydzień

- **Wybierz widok.** Zależnie od szerokości ekranu możesz wyświetlić 1, 3, 5 lub 7 dni.
  Kliknij nagłówek dnia, żeby przejść do wybranej daty albo oznaczyć urodziny,
  rocznicę czy wyjazd.
- **Uporządkuj zadania.** Wpisz `# Po pracy`, żeby dodać nagłówek, albo `---`,
  żeby wstawić separator. Naciśnij **Shift + Enter** na zadaniu, aby otworzyć
  szczegóły i dodać notatki w formacie Markdown.
- **Zaplanuj regularne zajęcia.** W kolumnie dnia wpisz `Basen we wtorki i czwartki`.
  Przed zapisaniem sprawdź podpowiedź z harmonogramem. Opcja **Edytuj serię**
  pozwala zmienić pojedyncze wystąpienie lub całą serię.

<details>
<summary>Zobacz edytor zadania cyklicznego i pięć najbliższych terminów</summary>

![Basen we wtorki i czwartki ze wspólną notatką o pakowaniu i podglądem pięciu terminów](docs/screenshots/repeat-pl.png)

Dayferry rozpoznaje polskie i angielskie reguły niezależnie od języka interfejsu.
Wypróbuj `Kwiaty co 3 dni` lub `Read every weekday`. Jeśli chcesz zachować
dosłowną treść, zacznij wpis od znaku `\`.

</details>

## Na telefonie

Zainstaluj Dayferry z przeglądarki. Przesuń palcem po pustym miejscu, aby
zmienić dzień. Przytrzymaj zadanie, żeby je przeciągnąć. Po włączeniu opcji
**Gesty na telefonie** w ustawieniach przesunięcie zadania w prawo przeniesie
je na jutro, a w lewo wyśle do kosza.

| Dzisiaj | Kalendarz | Wyszukiwanie |
| :---: | :---: | :---: |
| ![Zadania na dziś pod dwoma nagłówkami](docs/screenshots/today-pl.png) | ![Widok miesiąca z weekendami i oznaczonymi dniami](docs/screenshots/calendar-pl.png) | ![Wyniki wyszukiwania w zadaniach i notatkach według dat](docs/screenshots/search-pl.png) |

**Praca offline.** Najpierw otwórz planer z dostępem do sieci. Aplikacja zachowa
ostatnio wczytane dni na urządzeniu i wyśle zapisane zmiany po odzyskaniu
połączenia. Przed przejściem na inne urządzenie sprawdź, czy w menu
**Konto → Synchronizacja i import** są jeszcze oczekujące zmiany.

**Język.** Przy pierwszym uruchomieniu Dayferry sprawdza preferowane języki
przeglądarki. Polski lub angielski wybierzesz na ekranie logowania i w menu
**Konto → Ustawienia → Język**. Każda przeglądarka pamięta swój wybór także offline.

## Dane i integracje

| Cel | Jak zacząć |
| --- | --- |
| Eksport danych | Zsynchronizuj urządzenia i wybierz **Konto → Synchronizacja i import → Pobierz aktualną kopię**. [Import i eksport JSON](docs/guide.md#sync-and-import) |
| Kopia całej instalacji | Zaplanuj regularne kopie SQLite i sprawdź odtwarzanie bazy. [Instrukcja kopii zapasowych](docs/backup.md) |
| Połączenie z asystentem AI | Utwórz osobny token z datą ważności dla każdego klienta. Zacznij od dostępu tylko do odczytu. [Konfiguracja MCP](docs/mcp.md) |
| Lokalne skrypty | Użyj [narzędzia JSON CLI](AGENTS.md) z lokalną wersją testową. |

## Rozwój projektu

Interfejs powstał w React i Vite ([apps/web](apps/web)), a serwer korzysta z Fastify
i SQLite ([apps/api](apps/api)). Wspólne reguły znajdziesz w [packages/domain](packages/domain).
[Testy Playwright](e2e) obejmują przeglądarki komputerowe i mobilne.

Dokumentacja techniczna jest po angielsku.

[Konfiguracja lokalna](docs/running-locally.md) · [Współtworzenie i testy](CONTRIBUTING.md) ·
[Dodawanie języków](docs/localization.md) · [Projekt aplikacji](PLAN.md) ·
[Bezpieczeństwo](SECURITY.md) · [Licencja MIT](LICENSE)
