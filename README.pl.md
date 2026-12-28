# Dayferry

[English](README.md) · **Polski**

Dayferry to osobisty planer tygodniowy, który możesz uruchomić na własnym serwerze.
Każdy dzień ma swoją kolumnę. Przeciągnij zadanie na piątek, zapisz książkę
na liście pod kalendarzem albo wpisz `Spacer w weekendy`, aby utworzyć serię.
Niewykonane zadania z poprzednich dni automatycznie przechodzą na dziś.

![Dayferry w ciemnym motywie z pięcioma dniami i trzema listami](docs/dayferry-pl.png)

Jedna instalacja obsługuje jedną osobę na wielu urządzeniach. Możesz zainstalować
aplikację na telefonie, wprowadzać zmiany bez sieci i zsynchronizować je po
odzyskaniu połączenia. Dane trafiają do bazy SQLite.

## Uruchomienie lokalne

Użyj Node.js z serii 22 w wersji co najmniej 22.18. W świeżo pobranym projekcie wykonaj

```sh
npm ci
cp .env.example .env
npm run dev
```

Otwórz [localhost:5173](http://localhost:5173). Na ekranie logowania wybierz
**Polski** i **Zaloguj się do wersji testowej**. Ten tryb jest przeznaczony
do pracy lokalnej. Na serwerze skonfiguruj HTTPS i logowanie Google ograniczone
do jednego adresu e-mail.

## Język i kalendarz

Przy pierwszym uruchomieniu Dayferry sprawdza preferowane języki przeglądarki.
Język możesz zmienić przed zalogowaniem lub w menu **Konto → Ustawienia → Język**.
Wybór dotyczy tej przeglądarki. Ustawienia strefy czasowej i polskich świąt
są niezależne od języka.

- W kolumnie dnia wpisz `Czytanie w dni robocze`, `Kwiaty co 3 dni` lub
  `Trening w poniedziałki, środy i piątki`. Pod wpisem pojawi się opis reguły.
  Rozpocznij wpis od `\`, aby zachować go dosłownie.
- Kliknij nagłówek dnia i wybierz **Etykiety dni**, aby dodać urodziny lub rocznicę.
- W menu **Konto → Synchronizacja i import** sprawdzisz stan zapisu i pobierzesz
  kopię JSON. Możesz też wyświetlić podgląd importu pliku ze starszej wersji My2do.

## Dokumentacja techniczna po angielsku

[Konfiguracja lokalna](docs/running-locally.md) · [Własny serwer](docs/deployment.md) ·
[Kopie zapasowe](docs/backup.md) · [Agenci AI i MCP](docs/mcp.md) ·
[Dodawanie języków](docs/localization.md) · [Współtworzenie](CONTRIBUTING.md) ·
[Bezpieczeństwo](SECURITY.md)

Projekt jest dostępny na [licencji MIT](LICENSE).
