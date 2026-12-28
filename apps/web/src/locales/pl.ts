import { dateParts, weekday } from '@dayferry/domain';
import type { english } from './en.ts';

export const messages = {
  Language: 'Język',
  Tabs: 'Karty',
  'Edit “{0}”{1}{2}': 'Edytuj „{0}”{1}{2}',
  ' · Yearly': ' · Co roku',
  'Revoke access for “{0}”? This token will stop working immediately.':
    'Cofnąć dostęp dla „{0}”? Token od razu przestanie działać.',
  'Nothing for “{0}” on this device. Offline, search sees only what it has.':
    'Brak wyników dla „{0}” na tym urządzeniu. Offline można przeszukiwać tylko lokalne dane.',
  'Nothing found for “{0}”.': 'Brak wyników dla „{0}”.',
  'Showing the first {0}. Add a word to narrow it.':
    'Wyświetlono pierwsze {0} wyników. Dodaj słowo, aby zawęzić wyszukiwanie.',
  ', from {0}': ', od {0}',
  ', ended {0}': ', zakończono {0}',
  ', until {0}': ', do {0}',
  'Invalid backup. Check the file and preview again.':
    'Nieprawidłowa kopia. Sprawdź plik i ponów podgląd.',
  Account: 'Konto',
  'Signed in as': 'Zalogowano jako',
  'Sign out': 'Wyloguj się',
  'Could not load agent access. Check your connection and refresh.':
    'Nie udało się wczytać uprawnień agentów. Sprawdź połączenie i odśwież.',
  'Could not confirm creation. Refresh and revoke any token you did not receive.':
    'Nie udało się potwierdzić utworzenia tokenu. Odśwież i unieważnij tokeny, których nie udało się odebrać.',
  Revoke: 'Unieważnij',
  'Could not confirm revocation. Refresh to check access.':
    'Nie udało się potwierdzić unieważnienia. Odśwież, aby sprawdzić dostęp.',
  'AI agents': 'Agenci AI',
  Close: 'Zamknij',
  'Connect via MCP': 'Połącz przez MCP',
  'Save this token now. It will only appear once. Set DAYFERRY_TOKEN in your MCP client and run':
    'Zapisz token teraz. Zobaczysz go tylko raz. Ustaw DAYFERRY_TOKEN w kliencie MCP i uruchom',
  'from the project.': 'w katalogu projektu.',
  'New agent token': 'Nowy token agenta',
  'Select the token and copy it manually.': 'Zaznacz token i skopiuj go ręcznie.',
  Copied: 'Skopiowano',
  'Copy token': 'Kopiuj token',
  Done: 'Gotowe',
  'Agent name': 'Nazwa agenta',
  'Personal assistant': 'Osobisty asystent',
  Access: 'Dostęp',
  'Read only': 'Tylko odczyt',
  'Read and write': 'Odczyt i zapis',
  'Can read all tasks, notes, lists, repeating rules and trash.':
    'Może odczytywać wszystkie zadania, notatki, listy, reguły powtarzania i zawartość kosza.',
  'Can also create, edit, move and delete tasks, change lists and manage repeating rules.':
    'Może też tworzyć, edytować, przenosić i usuwać zadania, zmieniać listy i zarządzać regułami powtarzania.',
  'Expires in': 'Ważność tokenu',
  'Create token': 'Utwórz token',
  'Access tokens': 'Tokeny dostępu',
  Refresh: 'Odśwież',
  'No tokens yet.': 'Brak tokenów.',
  Revoked: 'Unieważniono',
  Expires: 'Wygasa',
  Expired: 'Wygasł',
  'Recent activity': 'Ostatnia aktywność',
  'Last 100 requests, including denied operations.': 'Ostatnie 100 żądań, w tym odrzucone.',
  'No activity yet.': 'Brak aktywności.',
  Failed: 'Błąd',
  'Dayferry cannot be reached. Check the connection.':
    'Nie można połączyć się z Dayferry. Sprawdź połączenie.',
  'Try again': 'Spróbuj ponownie',
  'Changes are waiting on this device. Sync all tabs before signing out.':
    'Na tym urządzeniu są oczekujące zmiany. Przed wylogowaniem zsynchronizuj wszystkie karty.',
  'Sign out failed. Check your connection and try again.':
    'Nie udało się wylogować. Sprawdź połączenie i spróbuj ponownie.',
  'Delete the repeating to-do “{0}”? Its to-dos from today on go too, unless they were changed or done.':
    'Usunąć cykliczne zadanie „{0}”? Usunięte zostaną również wystąpienia od dziś, z wyjątkiem zmienionych i ukończonych.',
  Delete: 'Usuń',
  'Light theme': 'Jasny motyw',
  'Dark theme': 'Ciemny motyw',
  'Undo last change': 'Cofnij ostatnią zmianę',
  'Nothing to undo.': 'Nie ma zmian do cofnięcia.',
  'Sync and import': 'Synchronizacja i import',
  Trash: 'Kosz',
  Preferences: 'Ustawienia',
  'Keyboard shortcuts': 'Skróty klawiszowe',
  Days: 'Dni',
  'Back {0} days': 'Wstecz o {0} dni',
  'Previous day': 'Poprzedni dzień',
  Today: 'Dzisiaj',
  'Next day': 'Następny dzień',
  'Forward {0} days': 'Dalej o {0} dni',
  'Days shown': 'Liczba dni',
  Search: 'Szukaj',
  'Repeating to-dos': 'Zadania cykliczne',
  'Local save failed. Keep this tab open until changes sync.':
    'Zapis lokalny się nie powiódł. Pozostaw tę kartę otwartą do zakończenia synchronizacji.',
  'Offline. Saving changes on this device…': 'Offline. Zapisywanie zmian na urządzeniu…',
  'Offline. Keep this tab open until changes sync.':
    'Offline. Pozostaw tę kartę otwartą do zakończenia synchronizacji.',
  'Offline. Showing the board as this device last saw it.':
    'Offline. Wyświetlam ostatni stan zapisany na tym urządzeniu.',
  'Try now': 'Spróbuj teraz',
  'Dayferry could not be reached.': 'Nie można połączyć się z Dayferry.',
  Screens: 'Widoki',
  Lists: 'Listy',
  'Not on this device. It shows once you are online.':
    'Brak danych na tym urządzeniu. Pojawią się po połączeniu z siecią.',
  Cancel: 'Anuluj',
  'Move to date': 'Przenieś na dzień',
  'Go to date': 'Przejdź do daty',
  'Previous month': 'Poprzedni miesiąc',
  'Next month': 'Następny miesiąc',
  Mo: 'Pn',
  Tu: 'Wt',
  We: 'Śr',
  Th: 'Cz',
  Fr: 'Pt',
  Sa: 'So',
  Su: 'Nd',
  Date: 'Data',
  'Day labels': 'Etykiety dni',
  Move: 'Przenieś',
  Go: 'Przejdź',
  'Go to date from {0}': 'Przejdź do daty z dnia {0}',
  'Add a to-do on {0}': 'Dodaj zadanie na dzień {0}',
  Custom: 'Własna',
  Birthday: 'Urodziny',
  Anniversary: 'Rocznica',
  'This label was removed on another device. Close and reopen Day labels.':
    'Etykieta została usunięta na innym urządzeniu. Zamknij i ponownie otwórz etykiety dni.',
  'Edit label': 'Edytuj etykietę',
  'New label': 'Nowa etykieta',
  Type: 'Typ',
  'First date': 'Data początkowa',
  'Repeat yearly': 'Powtarzaj co roku',
  Keep: 'Zachowaj',
  'Delete label': 'Usuń etykietę',
  ' for all years': ' ze wszystkich lat',
  Save: 'Zapisz',
  Add: 'Dodaj',
  'just now': 'przed chwilą',
  'at {0}': 'o {0}',
  'on {0}': '{0}',
  'Details of “{0}”': 'Szczegóły zadania „{0}”',
  'Done; mark not done': 'Ukończone. Oznacz jako niewykonane',
  'Mark done': 'Oznacz jako ukończone',
  'Mark not done': 'Oznacz jako niewykonane',
  'To-do text': 'Treść zadania',
  'Edit series': 'Edytuj serię',
  'Make repeating': 'Ustaw powtarzanie',
  '· Changes here affect only this occurrence.': '· Zmiany dotyczą tylko tego wystąpienia.',
  Notes: 'Notatki',
  'Notes view': 'Widok notatek',
  Write: 'Edycja',
  Preview: 'Podgląd',
  'Notes, in Markdown: **bold**, *italic*, - lists, [links](https://…)':
    'Notatki w Markdown. **Pogrubienie**, *kursywa*, - listy, [linki](https://…)',
  'No notes yet.': 'Brak notatek.',
  'Saving…': 'Zapisywanie…',
  'Saved {0}': 'Zapisano {0}',
  Anywhere: 'W dowolnym miejscu',
  'Previous or next day': 'Poprzedni lub następny dzień',
  'Back or forward a screen of days': 'Przesuń widok o cały ekran dni',
  'Back to today': 'Wróć do dzisiaj',
  'Add a to-do to today': 'Dodaj zadanie na dziś',
  'Undo edit, completion, move or deletion':
    'Cofnij edycję, ukończenie, przeniesienie lub usunięcie',
  'Show or hide the lists': 'Pokaż lub ukryj listy',
  'These shortcuts': 'Pokaż skróty',
  'On a to-do': 'W zadaniu',
  'Go to the next to-do': 'Przejdź do następnego zadania',
  'Edit it': 'Edytuj zadanie',
  'Open its details and notes': 'Otwórz szczegóły i notatki',
  'Move it up or down': 'Przenieś w górę lub w dół',
  'Move it to the day or list beside': 'Przenieś do sąsiedniego dnia lub listy',
  'Stop editing, or close a panel': 'Zakończ edycję lub zamknij panel',
  or: 'lub',
  'List name': 'Nazwa listy',
  Rename: 'Zmień nazwę',
  'More for “{0}”': 'Więcej opcji listy „{0}”',
  'Move left': 'Przesuń w lewo',
  'Move right': 'Przesuń w prawo',
  'Delete list': 'Usuń listę',
  'Add a to-do to {0}': 'Dodaj zadanie do listy „{0}”',
  'Delete the list “{0}” and {1} in it?':
    'Usunąć listę „{0}” wraz z zadaniami? Liczba zadań na liście wynosi {1}.',
  'Delete the tab “{0}” with {1} and {2}?':
    'Usunąć kartę „{0}” wraz z zawartością? Liczba list wynosi {1}, a zadań {2}.',
  'Delete tab': 'Usuń kartę',
  'Show the lists': 'Pokaż listy',
  'Hide the lists': 'Ukryj listy',
  'New list name': 'Nazwa nowej listy',
  'Add a list': 'Dodaj listę',
  'Lists hold to-dos without a date, such as “Someday”.':
    'Na listach możesz zapisywać zadania bez daty, np. „Kiedyś”.',
  'Height of the lists': 'Wysokość panelu list',
  'Not done': 'Niewykonane',
  'Add a to-do': 'Dodaj zadanie',
  Small: 'Mały',
  Medium: 'Średni',
  Large: 'Duży',
  Compact: 'Małe',
  Normal: 'Zwykłe',
  Roomy: 'Duże',
  Look: 'Wygląd',
  Theme: 'Motyw',
  Light: 'Jasny',
  Dark: 'Ciemny',
  Accent: 'Kolor',
  'Text size': 'Rozmiar tekstu',
  Spacing: 'Odstępy',
  'Ruled lines': 'Linie',
  'List style': 'Styl list',
  'Lines starting with a hyphen and space': 'Wiersze zaczynające się od łącznika i spacji',
  'Bullet style': 'Styl punktora',
  Plain: 'Brak',
  Circle: 'Koło',
  Square: 'Kwadrat',
  Indent: 'Wcięcie',
  Calendar: 'Kalendarz',
  'Polish holidays': 'Polskie święta',
  'Open a date and choose Day labels to add birthdays, anniversaries or custom labels.':
    'Otwórz datę i wybierz Etykiety dni, aby dodać urodziny, rocznice lub własne etykiety.',
  'Swipe tasks on mobile': 'Gesty na telefonie',
  'Swipe a task right for tomorrow or left for Trash. Swipe empty space to change days.':
    'Przesuń zadanie w prawo, aby przenieść je na jutro, lub w lewo, aby je usunąć. Przesuń po pustym miejscu, aby zmienić dzień.',
  Board: 'Planer',
  'First day': 'Pierwszy dzień',
  'Yesterday shows only with three days or more.':
    'Wczoraj widać tylko przy co najmniej trzech dniach.',
  Yesterday: 'Wczoraj',
  'Show done to-dos': 'Pokaż ukończone zadania',
  Time: 'Czas',
  Timezone: 'Strefa czasowa',
  'A new day starts at midnight here, and unfinished to-dos move to it.':
    'O północy w tej strefie zaczyna się nowy dzień i przechodzą na niego niewykonane zadania.',
  'Use this device’s timezone,': 'Użyj strefy urządzenia,',
  'Your data': 'Twoje dane',
  'Everything in one file: to-dos, notes, lists, repeating to-dos and these preferences.':
    'Jeden plik z zadaniami, notatkami, listami, zadaniami cyklicznymi i ustawieniami.',
  'Download a copy': 'Pobierz kopię',
  'Your colour': 'Własny kolor',
  '{0}, the default': '{0}, domyślny',
  'Pick another colour': 'Wybierz inny kolor',
  'Say what to do.': 'Wpisz treść zadania.',
  'Repeat every 1 to {0} {1}.': 'Wybierz odstęp od 1 do {0} ({1}).',
  'Choose the first day.': 'Wybierz pierwszy dzień.',
  'Choose the last day, or let it go on.': 'Wybierz ostatni dzień lub wyłącz datę końcową.',
  'The last day cannot be before the first.': 'Ostatni dzień nie może poprzedzać pierwszego.',
  Sunday: 'Niedziela',
  Monday: 'Poniedziałek',
  Tuesday: 'Wtorek',
  Wednesday: 'Środa',
  Thursday: 'Czwartek',
  Friday: 'Piątek',
  Saturday: 'Sobota',
  'Change a repeating to-do': 'Edytuj zadanie cykliczne',
  'New repeating to-do': 'Nowe zadanie cykliczne',
  'Apply changes to': 'Zastosuj zmiany do',
  'Only this occurrence': 'Tylko tego wystąpienia',
  'Today and later': 'Dzisiejszego i kolejnych',
  'This and future occurrences': 'Tego i kolejnych wystąpień',
  'Entire series, including past dates': 'Całej serii, łącznie z przeszłymi datami',
  'Choose this date or a later one.': 'Wybierz tę lub późniejszą datę.',
  'No date matches this schedule.': 'Żaden termin nie pasuje do tego harmonogramu.',
  'To-do': 'Zadanie',
  'Shared notes': 'Wspólne notatki',
  'Repeat every': 'Powtarzaj co',
  'How many': 'Liczba',
  'Of what': 'Jednostka',
  Weekdays: 'Dni robocze',
  Weekends: 'Weekendy',
  'Last day': 'Ostatni dzień',
  'Upcoming dates': 'Najbliższe terminy',
  'No upcoming dates': 'Brak kolejnych terminów',
  'Completed, moved and individually edited tasks keep their changes.':
    'Ukończone, przeniesione i osobno edytowane zadania zachowają swoje zmiany.',
  Daily: 'Codziennie',
  Weekly: 'Co tydzień',
  Monthly: 'Co miesiąc',
  Yearly: 'Co rok',
  'On any day, try “Read every weekday” or “Spacer w weekendy”. Start with a backslash (\\) to keep the wording.':
    'Wpisz np. „Czytanie w dni robocze” lub „Spacer w weekendy”. Zacznij od ukośnika odwrotnego (\\), aby zachować dosłowną treść.',
  'Nothing repeats yet. A repeating to-do shows up on each of its days, where each one can be done, moved, or changed on its own.':
    'Nie masz jeszcze zadań cyklicznych. Każde wystąpienie możesz osobno ukończyć, przenieść lub zmienić.',
  'Search to-dos and notes': 'Szukaj zadań i notatek',
  'Type at least two letters.': 'Wpisz co najmniej dwie litery.',
  'Search did not work. Try again in a moment.':
    'Wyszukiwanie się nie powiodło. Spróbuj za chwilę.',
  Results: 'Wyniki',
  'Offline: found among what this device has.':
    'Offline. Wyniki z danych zapisanych na urządzeniu.',
  'One week at a time.': 'Tydzień po tygodniu.',
  'Sign in with Google': 'Zaloguj się przez Google',
  'Sign in for development': 'Zaloguj się do wersji testowej',
  'No way to sign in is configured on this server.':
    'Na tym serwerze nie skonfigurowano logowania.',
  'Sync complete.': 'Synchronizacja zakończona.',
  'Sync incomplete. Check your connection and try again.':
    'Nie udało się zakończyć synchronizacji. Sprawdź połączenie i spróbuj ponownie.',
  'Import complete.': 'Import zakończony.',
  'Choose a file up to 16 MiB.': 'Wybierz plik o rozmiarze do 16 MiB.',
  'Invalid JSON file.': 'Nieprawidłowy plik JSON.',
  'Could not confirm the import. Sync and preview again.':
    'Nie udało się potwierdzić importu. Zsynchronizuj i ponownie sprawdź podgląd.',
  'Cannot reach Dayferry. Try again online.':
    'Nie można połączyć się z Dayferry. Spróbuj po połączeniu z siecią.',
  'Import failed.': 'Import się nie powiódł.',
  Offline: 'Offline',
  'Syncing…': 'Synchronizacja…',
  'Saving changes…': 'Zapisywanie zmian…',
  'Refresh needed': 'Odśwież widok',
  Connected: 'Połączono',
  'Last save on this device': 'Ostatni zapis na tym urządzeniu',
  'No confirmed save yet': 'Brak potwierdzonego zapisu',
  'Sync now': 'Synchronizuj teraz',
  'Import a Dayferry backup': 'Importuj kopię Dayferry',
  'Add missing records from a JSON export up to 16 MiB. Existing records stay unchanged. Deleted items stay deleted.':
    'Dodaj brakujące dane z pliku JSON o rozmiarze do 16 MiB. Istniejące wpisy pozostaną bez zmian, a usunięte nie zostaną przywrócone.',
  'Download current backup': 'Pobierz aktualną kopię',
  'Dayferry JSON backup': 'Kopia JSON Dayferry',
  'Replace my preferences': 'Zastąp moje ustawienia',
  'Import preview': 'Podgląd importu',
  Exported: 'Data eksportu',
  'To-dos': 'Zadania',
  'Repeating rules': 'Reguły powtarzania',
  'Included as deleted': 'W tym usunięte',
  'Skipped or already present': 'Pominięte lub już istniejące',
  'This will replace all preferences, including your time zone.':
    'Zastąpi to wszystkie ustawienia, w tym strefę czasową.',
  'Sync pending changes before importing.': 'Przed importem zsynchronizuj oczekujące zmiany.',
  'Working…': 'Przetwarzanie…',
  'Confirm import': 'Potwierdź import',
  'Preview import': 'Podgląd importu',
  'Tabs of lists': 'Karty list',
  'Tab name': 'Nazwa karty',
  'More for the tab “{0}”': 'Więcej opcji karty „{0}”',
  'Rename tab': 'Zmień nazwę karty',
  'Move tab left': 'Przesuń kartę w lewo',
  'Move tab right': 'Przesuń kartę w prawo',
  'New tab name': 'Nazwa nowej karty',
  'Add a tab': 'Dodaj kartę',
  Dismiss: 'Zamknij',
  'Edit the divider': 'Edytuj separator',
  ', a heading': ', nagłówek',
  ', a repeating to-do': ', zadanie cykliczne',
  'Mark “{0}” not done': 'Oznacz „{0}” jako niewykonane',
  'Mark “{0}” done': 'Oznacz „{0}” jako ukończone',
  Repeats: 'Powtarza się',
  'Has notes': 'Ma notatki',
  'Open “{0}”': 'Otwórz „{0}”',
  'Details and notes': 'Szczegóły i notatki',
  'Delete “{0}”': 'Usuń „{0}”',
  'Only recent deletions in this tab are available.':
    'Dostępne są tylko zadania niedawno usunięte w tej karcie.',
  'Loading…': 'Wczytywanie…',
  'Trash is empty.': 'Kosz jest pusty.',
  Deleted: 'Usunięto',
  'Restore ': 'Przywróć ',
  Restore: 'Przywróć',
  'Dayferry could not be reached': 'Nie można połączyć się z Dayferry',
  'Incomplete response': 'Niepełna odpowiedź',
  Tomorrow: 'Jutro',
  'A list': 'Lista',
  Orange: 'Pomarańczowy',
  Red: 'Czerwony',
  Pink: 'Różowy',
  Violet: 'Fioletowy',
  Blue: 'Niebieski',
  Teal: 'Turkusowy',
  Green: 'Zielony',
  'That Google account is not allowed to use this Dayferry instance.':
    'To konto Google nie ma dostępu do tej instancji Dayferry.',
  'Google has not verified that address yet.': 'Google nie potwierdziło jeszcze tego adresu.',
  'The sign-in took too long. Try again.': 'Logowanie trwało za długo. Spróbuj ponownie.',
  'Signing in did not work. Try again.': 'Nie udało się zalogować. Spróbuj ponownie.',
  'Google could not be reached. Try again in a moment.':
    'Nie można połączyć się z Google. Spróbuj za chwilę.',
  'Your settings could not be loaded.': 'Nie udało się wczytać ustawień.',
  ' · Queued offline': ' · W kolejce offline',
  'Deleted “{0}”': 'Usunięto „{0}”',
  Undo: 'Cofnij',
  'Restored “{0}”': 'Przywrócono „{0}”',
  'This to-do changed since then. Nothing was undone.':
    'Od tego czasu zadanie się zmieniło. Nie cofnięto zmian.',
  'Undid the last change.': 'Cofnięto ostatnią zmianę.',
  'Already on tomorrow’s list.': 'Zadanie jest już na jutro.',
  'Moved to tomorrow': 'Przeniesiono na jutro',
  'Undo newer changes first.': 'Najpierw cofnij nowsze zmiany.',
  'Another device deleted this to-do later. It stays deleted.':
    'Zadanie usunięto później na innym urządzeniu. Pozostanie w koszu.',
  'A change could not be saved, so the board was reloaded.':
    'Nie udało się zapisać zmiany. Planer został ponownie wczytany.',
};

const plural = new Intl.PluralRules('pl');
const form = (n: number) => {
  const category = plural.select(n);
  return category === 'one' ? 0 : category === 'few' ? 1 : 2;
};
const units = {
  day: ['dzień', 'dni', 'dni'],
  week: ['tydzień', 'tygodnie', 'tygodni'],
  month: ['miesiąc', 'miesiące', 'miesięcy'],
  year: ['rok', 'lata', 'lat'],
};
const pending = (n: number) =>
  `${n} ${['oczekująca zmiana', 'oczekujące zmiany', 'oczekujących zmian'][form(n)]}`;
const months = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const weekdays = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];

const operations: Record<string, string> = {
  calendar: 'kalendarz',
  search_tasks: 'wyszukiwanie zadań',
  list_boards: 'odczyt list',
  list_rules: 'odczyt reguł',
  list_trash: 'odczyt kosza',
  create_task: 'utworzenie zadania',
  edit_task: 'edycja zadania',
  move_task: 'przeniesienie zadania',
  delete_task: 'usunięcie zadania',
  restore_task: 'przywrócenie zadania',
  create_tab: 'utworzenie karty',
  rename_tab: 'zmiana nazwy karty',
  move_tab: 'przeniesienie karty',
  create_list: 'utworzenie listy',
  rename_list: 'zmiana nazwy listy',
  move_list: 'przeniesienie listy',
  create_rule: 'utworzenie reguły',
  edit_rule: 'edycja reguły',
  delete_rule: 'usunięcie reguły',
  access: 'sprawdzenie dostępu',
  forbidden: 'odmowa dostępu',
};

export const polish: typeof english = {
  name: 'Polski',
  operation: (name) => operations[name] ?? name,
  locale: 'pl-PL',
  units,
  form,
  pending,
  sync: (n) => `W tej karcie: ${pending(n)}`,
  waiting: (n) => `Offline. Na urządzeniu: ${pending(n)}. Zapis po odzyskaniu połączenia.`,
  minutes: (n) => `${n} ${['minutę', 'minuty', 'minut'][form(n)]} temu`,
  trash: (n) =>
    `Przez ${n} dni od usunięcia możesz przywrócić zadania na pierwotny dzień lub listę.`,
  tasks: (n) => String(n),
  lists: (n) => String(n),
  describeRule({ unit, every, startDate, weekdays: days, anchorDay }) {
    const interval =
      every === 1
        ? { day: 'Codziennie', week: 'Co tydzień', month: 'Co miesiąc', year: 'Co rok' }[unit]
        : `Co ${every} ${units[unit][form(every)]}`;
    if (unit === 'day') return interval;
    if (unit === 'week') {
      const selected = days?.length
        ? [...new Set(days)].sort((a, b) => (a || 7) - (b || 7))
        : [weekday(startDate)];
      if (every === 1 && selected.join() === '1,2,3,4,5') return 'W dni robocze';
      if (every === 1 && selected.join() === '6,0') return 'W weekendy';
      return interval + ' · ' + selected.map((d) => weekdays[d]).join(', ');
    }
    const [, month, first] = dateParts(startDate);
    const day = anchorDay ?? first;
    if (unit === 'month')
      return `${interval} · ${day}. dnia${day > 28 ? ', a w krótszym miesiącu ostatniego dnia' : ''}`;
    return (
      interval +
      ' · ' +
      months.format(Date.UTC(2000, month - 1, day)) +
      (month === 2 && day === 29 ? ', a w latach nieprzestępnych 28 lutego' : '')
    );
  },
};
