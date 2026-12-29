# CO3 Worklog

React + Vite. Przeglądarka pobiera własne wpisy użytkownika z `cococo.atlassian.net` przez API Atlassiana. Serwer udostępnia wyłącznie statyczne pliki. Tokeny i stawki wpisuje się w aplikacji, po publikacji.

## Uruchomienie

Użyj Node.js 24 i npm. W katalogu projektu:

```sh
npm ci
npm run dev
```

Otwórz adres podany przez Vite. Do sprawdzenia wersji produkcyjnej, w tym działania offline:

```sh
npm test
npm run build
npm run preview -- --base /worklog/
```

## Publikacja na share.co3.io

### Przez API Share

`npm run deploy` buduje aplikację i publikuje ją w katalogu głównym projektu Worklog (`01MB0QKE744ZTKJJSRV1PW8TPJ`). Wymaga zmiennej środowiskowej `SHARE_API_KEY` z kluczem z zakładki **API** tego projektu. To osobny klucz, niezależny od tokenu Jira i dostępu odbiorcy. W lokalnym terminalu macOS (zsh) możesz podać go bez zapisywania wartości w historii:

```zsh
read -rs 'SHARE_API_KEY?Share API key: '
SHARE_API_KEY="$SHARE_API_KEY" npm run deploy
unset SHARE_API_KEY
```

Skrypt `deploy.js` wysyła najpierw zasoby, potem `index.html`, na końcu `sw.js`. Sprawdza ścieżki i rozmiary po wysyłce. Nie usuwa poprzednich plików z `assets/`, z których mogą korzystać otwarte karty. Nie umieszczaj klucza w `src/`, `public/` ani w zmiennych `VITE_*`.

### Ręcznie

1. Po `npm run build` wgraj **zawartość `dist/`** do osobnego katalogu, np. `https://share.co3.io/worklog/`. Zachowaj strukturę: `index.html`, `sw.js`, `co3.png`, `assets/`. Ścieżki są względne, więc nazwę katalogu możesz zmienić.
2. Skonfiguruj HTTPS i wejście przez adres z końcowym `/`. Serwer powinien zwracać `index.html` dla katalogu, a dla `sw.js` i modułów JS właściwe pliki z typem JavaScript. Ustaw `Cache-Control: no-cache` dla `index.html` i `sw.js`. Przy aktualizacji opublikuj zasoby przed `index.html` i `sw.js` albo podmień cały katalog atomowo.
3. Otwórz stronę online. Po połączeniu konta sprawdź status **Jira synced** i porównaj znany dzień z Jirą. Pobierz TSV. Następnie przeładuj stronę offline, odblokuj profil i sprawdź, czy widać zapisany miesiąc, a eksport jest wyłączony.

Otwarta karta sprawdza aktualizacje co 4 godziny, a po uśpieniu nadrabia zaległe sprawdzenie przy powrocie. Możesz też wybrać **Settings → App updates → Check for updates**. Gdy aktualizacja jest gotowa, **Update to new version** pojawia się w ustawieniach i w nagłówku, również przed odblokowaniem. Kliknięcie aktywuje nową wersję i przeładowuje aplikację. Zapisz wcześniej zmiany we wszystkich kartach.

Po odświeżeniu online przeglądarka pobiera aktualny HTML z serwera. Offline service worker korzysta z ostatniej zainstalowanej wersji. Przechowuje tylko pliki z buildu w zakresie katalogu aplikacji. Po zmianie adresu katalogu aplikacja użyje osobnej bazy lokalnej.

Jeżeli po wdrożeniu widać stary wygląd, odśwież stronę online i kliknij **Update to new version** (wcześniej **Update**). Możesz też zamknąć wszystkie karty Worklog po pobraniu aktualizacji i otworzyć aplikację ponownie. W oknie prywatnym po zalogowaniu do hostingu sprawdzisz wersję bez dotychczasowej pamięci podręcznej. Nie usuwaj danych witryny — stracisz zapisane profile.

## Pierwsze połączenie

1. W [ustawieniach Atlassiana](https://id.atlassian.com/manage-profile/security/api-tokens) wybierz **Create API token with scopes**, aplikację Jira i uprawnienia `read:jira-user` oraz `read:jira-work`.
2. Podaj w Worklog adres e-mail konta Atlassian i token. Wybierz **B2B** z miesięczną podstawą netto w PLN albo **UoP**. Utwórz osobne hasło lokalne (minimum 10 znaków).
3. W **Settings** możesz zmienić nazwisko do raportów. Rozwiń **Jira connection**, żeby wymienić wygasły token lub dodać klucze zadań do **Extra Jira issue keys**. JQL przeszukuje tylko ostatnie 1000 wpisów na zadanie. Dodane klucze są sprawdzane bezpośrednio, a powtarzające się wpisy liczone raz.

Przeglądarka musi zezwalać na IndexedDB i połączenia z `https://api.atlassian.com`. W razie błędu sprawdź ważność i zakres tokenu, dostęp do zadań oraz ewentualne ograniczenia CORS lub CSP w przeglądarce. Po poprawieniu ustawień użyj **Refresh**.

Wyszukiwanie używa `GET /search/jql` z `nextPageToken`. Wariant `POST` z przeglądarki na `share.co3.io` może zostać odrzucony przez Jirę z `403 XSRF check failed`. Jeśli widzisz taki błąd, odśwież aplikację i kliknij **Update to new version**, gdy przycisk się pojawi.

## Rozliczenie miesiąca

- Pierwsze otwarcie pokazuje bieżący miesiąc w Warszawie, kolejne przywracają ostatni wybór profilu. Cały wpis przypada na dzień rozpoczęcia w `Europe/Warsaw`. Kliknij datę z wpisami, aby zobaczyć zadania i czas.
- Pasek nad kalendarzem porównuje wszystkie godziny z miesiąca z normą 8 h za każdy wymagany dzień. W trwającym miesiącu norma obejmuje dni do wczoraj włącznie (Warszawa), w zakończonym cały miesiąc. **Required** w podsumowaniu zawsze pokazuje pełną normę miesięczną. Nadwyżki i praca w weekendy lub święta pokrywają braki, np. przy 152/152 h nie ma alertu o godzinach.
- Kolory dat pokazują wynik każdego dnia niezależnie od bilansu. Czerwień oznacza miniony dzień pracy bez wpisów, żółty — niepełny dzień lub pracę na urlopie, jasnozielony — czas zalogowany w dzień wolny. Wszystkie wpisy wchodzą do sumy i TSV. Osobne ostrzeżenie o pracy na urlopie nie blokuje rozliczenia.
- Kliknij dzień dwukrotnie, aby otworzyć edycję, albo wybierz **Edit day** w szczegółach. **Mark days** obejmuje zakres w obrębie miesiąca. **Use calendar** przywraca polski kalendarz. Urlop i odbiór pomijają dni wolne. Możesz ręcznie oznaczyć dzień jako roboczy lub świąteczny.
- Zmiana umowy lub stawki w **Settings** obowiązuje od wybranego miesiąca do kolejnej zapisanej zmiany. B2B: `podstawa × (dni robocze − urlop bezpłatny) / dni robocze`, z zaokrągleniem końcowej kwoty do groszy. Przy 21 dniach roboczych, jednym dniu odbioru i jednym bezpłatnym należność to 20/21 podstawy. UoP pomija fakturę.
- Kliknij dowolną wyświetlaną kwotę, aby zastąpić wszystkie kwoty napisem **Hidden**. Kliknij **Hidden**, aby je pokazać. Profil zapamiętuje wybór. Stawkę zmienisz ikoną ołówka przy widocznej kwocie w **Settings**.
- W **Monthly summary** rozwiń ostrzeżenie, żeby zobaczyć daty, lub **Email preview**, żeby sprawdzić wiadomość. Pobierz TSV, potem użyj **Copy email** lub **Open in Gmail**. Dołącz ręcznie TSV oraz, dla B2B, własną fakturę. Wyślij wiadomość w swoim kliencie poczty.

## Przypomnienia o fakturach B2B

1. W **Settings** przełącz **Invoice reminders** na **On** i zezwól witrynie na powiadomienia. Włączenie i wyłączenie działa od razu dla profilu, bez klikania **Save settings**.
2. Od ostatniego dnia pracy w miesiącu Worklog przypomina raz dziennie od 9:00 czasu warszawskiego, także w weekendy. Uwzględnia polskie święta, ręczne zmiany kalendarza, urlopy i dni odbioru. Jeśli cały miesiąc jest wolny, faktura trafi do zaległości od początku następnego miesiąca.
3. **Invoice due** otwiera najstarszy zaległy miesiąc. Zaznacz **Invoice issued** przy kwocie lub w podsumowaniu, żeby potwierdzić wystawienie za wyświetlany miesiąc. Cofnięcie zaznaczenia przywraca przypomnienia. Sam eksport ani otwarcie Gmaila nie potwierdzają wystawienia.

Worklog zaczyna od bieżącego miesiąca przy pierwszym odblokowaniu profilu z tą funkcją, niezależnie od miesiąca na ekranie. Niepotwierdzone miesiące B2B przechodzą na kolejne miesiące. Jedno powiadomienie obejmuje wszystkie zaległości. Statusy są szyfrowane w lokalnym profilu.

Powiadomienia wymagają otwartej karty z odblokowanym profilem. Po uśpieniu karty aplikacja sprawdza termin przy powrocie. Zamknięta strona statyczna nie ma działającego harmonogramu w tle. Ostrzeżenie w aplikacji działa również bez zgody na powiadomienia.

## Dane lokalne

Każdy profil ma zaszyfrowany w IndexedDB token, ustawienia, oznaczenia dni i ostatni kompletnie pobrany miesiąc. Hasła nie można odzyskać. Wyczyszczenie danych witryny usuwa lokalne ustawienia i oznaczenia. **Lock** blokuje profil, **Disconnect Jira** usuwa lokalny token i kopię wpisów, a **Delete local profile** usuwa cały profil. Token można unieważnić w Atlassianie.

Domyślnie po przeładowaniu trzeba ponownie podać hasło. Na zaufanym urządzeniu możesz zaznaczyć **Keep me signed in** przy tworzeniu lub odblokowywaniu profilu. Sesja jednego profilu przetrwa odświeżenie, aktualizację i restart przeglądarki. **Lock** usuwa zapisany klucz i blokuje ten profil także w innych otwartych kartach obsługujących BroadcastChannel. Nie zmienia to sesji logowania do hostingu Share.

Przy zapamiętanej sesji IndexedDB przechowuje nieeksportowalny klucz Web Crypto, a nie hasło. Każdy z dostępem do tej przeglądarki może wtedy otworzyć profil. Inne skrypty działające pod tym samym protokołem, domeną i portem `share.co3.io` mogą użyć klucza do odczytu danych. Ścieżka URL nie zapewnia izolacji.

Synchronizacja następuje po odblokowaniu, zmianie miesiąca, odzyskaniu połączenia, powrocie do karty po co najmniej 5 minutach i na żądanie. Po zamknięciu karty synchronizacja nie działa. Offline można przeglądać zapisany miesiąc, zmieniać urlopy i liczyć kwotę. Eksport i przygotowanie maila wymagają udanego odświeżenia online.

## Gdzie wprowadzać zmiany

- `src/main.jsx`, `Account.jsx`, `Days.jsx`, `Summary.jsx`, `ui.jsx` — widoki i formularze React. `src/Invoices.jsx` — potwierdzenia i powiadomienia.
- `src/month.js` — kalendarz, normy, faktura, TSV i wiadomość; `test/worklog.test.js` — testy reguł i odpowiedzi Jira.
- `src/jira.js` — REST API, paginacja i filtrowanie; `src/useWorklog.js` — synchronizacja i kolejka zapisów; `src/vault.js` — szyfrowanie i IndexedDB.
- `src/style.css` i `DESIGN.md` — wygląd. `src/useUpdates.js` — sprawdzanie aktualizacji. `build-worker.js` po buildzie Vite uzupełnia `src/sw.js` o listę plików i wersję cache.
