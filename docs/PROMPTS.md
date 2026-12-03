# Example prompts

Copy these into Claude Code with the Figwright plugin running in your Figma file. All data in them is made up. Change the details to fit your work.

Run prompts 1 and 2 first. Later prompts assume the design system exists in the file.

### 1. Check the connection

```
Ping Figma to check the connection, then tell me the name of the open file and the pages in it.
```

### 2. Build the design system

```
Use the designmate-system skill to build the design system in this file with the violet theme. When you finish, tell me what you created.
```

Use `neutral` for the default theme: slate greys with an indigo primary. Running this again updates the design system instead of making a second copy.

### 3. Update after a theme change

```
I edited themes/violet.tokens.json in this repository. Use the designmate-system skill to update the design system in this file from that theme file (give it the full path to the file), and tell me exactly what changed.
```

Setup copies the themes into the skill when it installs. Editing the repository file alone changes nothing, so give the skill the path as above, or run setup again after editing.

### 4. A reconciliation dashboard

```
Use the designmate-screens skill to design a desktop dashboard called "Daily reconciliation". Four KPI tiles: Matched 1,284, Unmatched 37, Pending 112, Total volume USD 482.9K. Below them, filters for date, status and provider, then a transactions table. Make up 10 rows with IDs, dates, amounts and a status of Matched, Pending or Failed.
```

### 5. A data table with amounts and statuses

```
Use the designmate-screens skill to design a "Payouts" page with one data table. Columns: Payout ID, Date, Recipient, Amount, Status. Make up 12 rows. Amounts must be right-aligned, in a tabular style, with the currency shown. Statuses use status pills. Add a search box and a Status filter above the table.
```

### 6. A form

```
Use the designmate-screens skill to design a "New invoice" form: customer, invoice date, due date, currency, a list of line items with description, quantity and unit price, and a total. One primary button, "Save invoice", and one secondary button, "Cancel". Show one field with an error message.
```

### 7. A report page

```
Use the designmate-screens skill to design a one-page monthly report for November: a title, a short summary sentence, three KPI tiles, a table of the top 8 merchants with volume and share, and a note at the bottom. Make up the numbers.
```

### 8. Empty, loading and error states

```
Take the Payouts page in this file and, using the designmate-screens skill, add three more frames next to it: one empty state (no payouts yet), one loading state, and one error state with a "Try again" button.
```

### 9. A settings screen

```
Use the designmate-screens skill to design a "Notifications" settings screen. Keep the app sidebar the same as the dashboard. In the content area, put a settings menu on the left, then a list of toggles for email, chat and weekly summary, and a Save button.
```

### 10. Review an existing screen

```
Look at the selected frame in Figma. Check it against the designmate-screens checklist: alignment, spacing, hierarchy, contrast, overflow and token use. Fix what you find and tell me what you changed.
```

### 11. Turn a design into code

```
Use the figma-codegen skill to build the selected frame as a React component with Tailwind. Use the colour names from out/violet/tailwind-theme.css instead of fixed colours. For spacing, use Tailwind's default spacing steps, which match the theme's 4 px scale, or the --dm-space-* variables from out/violet/tokens.css.
```

Make the theme files first with `node scripts/build-theme.mjs themes/violet.tokens.json --out out/violet`, and load both `tokens.css` and `tailwind-theme.css` in the app.

### 12. Match a desktop app's colours

```
Read <Designmate folder>/themes/README.md and the colour constants in this project. Make a table that maps each constant to the closest theme role, and mark any colour that has no match.
```

Run this in your app's project. `themes/README.md` is only in the Designmate folder, so replace `<Designmate folder>` with that folder's full path.
