# Translating Dayferry

The web app selects a language from the saved choice, the browser's preferred
languages in order, then English. Choose a language on the sign-in screen or
in **Account → Preferences**. The choice is local to this browser and origin.
Open tabs follow changes. Both catalogs ship with the application for offline use.

## Add a language

1. Copy [the Polish pack](../apps/web/src/locales/pl.ts) into
   `apps/web/src/locales/<code>.ts`. Use a lowercase base language code.
   Keep the English message keys and translate their values. Keep every
   numbered placeholder such as `{0}` and `{1}`. You can change their order.
2. Give the pack its native name and its preferred Intl locale. Adapt the
   functions for plurals, recurrence descriptions and activity labels. The
   [English pack](../apps/web/src/locales/en.ts) defines the required functions.
3. Import the pack and its messages into [i18n.ts](../apps/web/src/i18n.ts).
   Add a property to `languages` like `de: { ...german, messages: germanMessages }`.
   Both language menus use this registry. The type of `Message` comes from
   the keys of the Polish catalog. Add new English source keys there first,
   then supply a translation in each additional catalog.
4. Add examples for the new locale in [the unit tests](../apps/web/test/i18n.test.ts)
   and [browser tests](../e2e/language.spec.ts). Update language fallback tests
   if the new locale was previously used as an unsupported example. Check the narrowest phone layout,
   accessible names, dates, plurals and an offline reload.

Use `msg('Delete “{0}”', title)` for interface text. Pass task names, notes and
other user content as values. Render dates with the selected locale while
preserving the board's time zone and the ISO dates stored in SQLite.

English and Polish recurrence phrases work in either interface language.
To add new input phrases, extend the parser and tests in `packages/domain`.
CLI commands, API fields, MCP tool identifiers and saved data stay stable
when the interface language changes.
