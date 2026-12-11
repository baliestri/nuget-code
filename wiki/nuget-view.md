# NuGet view

The **NuGet** view is where the packages of a solution are managed: what is installed, what can be updated, the package sources, the folders NuGet keeps on disk and the log. This page is a reference of its tabs and controls as they are today. How the extension starts, selects a solution and keeps credentials is in [Extension](extension.md).

The view lives in the panel, beside Terminal and Output. To open it, select the **NuGet** tab of the panel, click the NuGet item of the [status bar](extension.md#status-bar), or run **NuGet: Open** from the Command Palette.

It has four tabs: [Packages](#packages-tab), [Sources](#sources-tab), [Folders](#folders-tab) and [Log](#log-tab). After them, **PMC** opens the [Package Manager Console](package-manager-console.md) in a terminal of the editor; it is a button, not a tab, and is hidden when `nuget.console.enabled` is off. The name of the open solution is shown at the right of the tab names; clicking it selects another one. What is chosen in the view, such as the tab, the target, the feed and the log columns, is remembered for the workspace.

Every tab has a column of buttons on its left, the side bar. It always starts with **Restore** and ends with **NuGet Settings** and **Help**; the buttons in between belong to the tab.

![NuGet Manager for VS Code in action](images/preview.gif)

The preview above shows the view running in VS Code; the tab screenshots below were taken from the development page of the view, with sample data, not from the editor.

## Packages tab

The tab lists the packages of the open solution and lets them be installed, updated and removed. It needs a solution: without one it offers to select it.

![The Packages tab, with a package selected](images/view-packages.png)

The line above the lists chooses what they are about:

| Control    | Description                                                                                                                              |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Search     | Filters the installed packages by name and is the text searched for on the feeds. It applies a moment after typing stops.                |
| Target     | The whole solution, or one project, with how many packages it declares. A project that could not be evaluated is listed but not offered. |
| Feed       | Every enabled feed, or one of them. **Manage Feeds…** goes to the [Sources tab](#sources-tab).                                           |
| Prerelease | Whether prerelease versions count as updates and appear in the search.                                                                   |

Under it, two lists:

- **Installed** shows the packages the target references, each with the versions in use and, at the right, the newest version when there is a newer one. Those packages are also listed above, in **Packages to Update**, where they can be ticked, one by one or all at once, and updated together with **Update**. The number beside the name of the list is how many have updates. A package the SDK adds on its own is dimmed and cannot be changed. A package that is not restored carries a warning that says in which projects.
- **Discover** shows what the feeds answer to the search, up to 100 packages, each with its newest version.

The Installed list ends with a third group, **Implicitly Installed Packages**: the packages the target has without referencing them, because a referenced package, or a referenced project, brings them. Each is shown with its versions in parentheses and, at the right, the newest version on the feeds. Their newest versions are asked for apart from the others, so they may arrive a moment later. A package that one project references and another only has through a dependency is in both groups.

Clicking the title of a group folds and unfolds it.

#### Known vulnerabilities

A package that has known vulnerabilities in a version the target has, referenced or implicitly installed, carries a shield on its line, in the colour of an error when the worst is high or critical and of a warning otherwise. Its tooltip says how many there are. The Installed tab counts those packages, and with the order "updates first" they come before everything else in their group.

The knowledge comes from the package sources that publish it, which nuget.org does and most private feeds do not; when the NuGet configuration has `auditSources`, those are asked instead. A package with no shield is one no feed warned about, which is not the same as one that is known to be safe. `NuGetAuditSuppress` and the other audit properties of the projects are not taken into account here.

Nothing is held back by a warning: a vulnerable version can be kept, and can be installed. `nuget.audit.enabled`, in [Settings](extension.md#settings), turns the check off.

#### Update metadata (`UpdatePolicy`, `UpdateNote`, `UpdateMinAge`, `UpdateGroup`)

Four optional item metadata properties are read only by this extension and ignored by MSBuild, NuGet and the SDK. Each can be written as an XML attribute or as a child element on a `<PackageReference>` or `<PackageVersion>`:

```xml
<PackageReference Include="Serilog" Version="3.1.1"
                  UpdatePolicy="Minor"
                  UpdateMinAge="7"
                  UpdateGroup="logging"
                  UpdateNote="4.x migration tracked in #123" />

<PackageVersion Include="Polly" Version="8.4.0">
  <UpdatePolicy>None</UpdatePolicy>
  <UpdateNote>Pinned for resilience audit</UpdateNote>
</PackageVersion>
```

| Metadata       | Values                          | Effect                                                                                                                                                                          |
| -------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `UpdatePolicy` | `All`, `Minor`, `Patch`, `None` | Controls which newer versions are suggested as updates (`All` is the default). `None` hides update suggestions while still querying feeds so the Version selector stays intact. |
| `UpdateNote`   | Free text                       | Shown in the row's pin indicator tooltip and in the details panel.                                                                                                              |
| `UpdateMinAge` | Non-negative integer (days)     | Only suggests versions published at least that many days ago. Feeds without publish dates are treated as eligible.                                                              |
| `UpdateGroup`  | Group name (case-insensitive)   | Groups related packages: adds **Update group** to the context menu and details panel, and warns when only part of a group is updated.                                           |

Precedence is project `PackageReference` > central `PackageVersion` (`Directory.Packages.props`) > imported `Directory.Build.props` / `Directory.Build.targets`. When two elements in the same file disagree, the more restrictive `UpdatePolicy` (`None > Patch > Minor > All`) and the larger `UpdateMinAge` win. Invalid values or MSBuild expressions (`$(...)`) fall back to the default and log a warning. None of these metadata properties block manual version selection in the details panel.

Selecting a package shows its details on the other side:

| Control                     | Description                                                                                                                                                     |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Version                     | The versions the feeds have, newest first. The buttons act on the version selected here. A version with known vulnerabilities says so, with the worst severity. |
| Known vulnerabilities       | Shown when a version the target has is affected: each advisory with its severity, worst first, as a link that opens in the browser.                             |
| Install (`+`)               | Beside the version: installs it in every project of the target that does not have the package. Beside a project: installs it in that project.                   |
| Change to this version      | Beside the version: moves every project that has the package to the selected version. Beside a project: moves that project. Upgrades and downgrades alike.      |
| Remove                      | Beside the version: removes the package from every project. Beside a project: removes it from that project.                                                     |
| Info                        | The description, the authors, the licence, the project page and the feed the details came from. Links open in the browser.                                      |
| Frameworks and Dependencies | The dependencies the package declares for each framework.                                                                                                       |

The projects of the target are listed under the details, the ones that reference the package first, each with the version it has. A project that only has the package through another shows that version in parentheses and which of its packages brings it; it can install the package, which makes it a reference of its own, and has nothing to change or remove.

A click applies the change at once; nothing asks for confirmation. Only one change or restore runs at a time: while one runs, the editor's [status bar](extension.md#status-bar) shows which step it is at and offers **Cancel Operation** on hover, and the view's actions are disabled until it finishes. Files that were already edited when an operation is cancelled stay edited.

When the change is done, the view shows only what went wrong: a restore that failed, a file that could not be written, a cancellation. A change can also do more than was asked, such as changing a version in `Directory.Packages.props` that other projects share. That is said in a notification of the editor, which can be silenced with **Don't Show Again**, and is always written to the output channel. See `nuget.notifications.operationWarnings` in [Settings](extension.md#settings).

### Context menu

A right click on a package, in either list, opens a menu for it and selects it. **Ctrl+.** opens the same menu for the selected package, wherever in the tab the focus is; a hint beside the names of the lists says so while a package is selected. The arrow keys move in the menu, Enter chooses and Escape closes it.

The menu only has what applies to the package:

| Item                                       | Shown for                                            | Description                                                                                                        |
| ------------------------------------------ | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Update _package_ in _target_ from … to …   | An installed package with a newer version            | Moves the projects of the target to the newest version.                                                            |
| Update group "_group_" (_n_ packages)      | A package in an `UpdateGroup` with updates available | Updates every outdated package in that group together.                                                             |
| Remove _package_ from …                    | An installed package that is not added by the SDK    | Removes it from the projects of the target that have it.                                                           |
| Show _version_ in File Explorer            | Each version that is restored                        | Shows the folder of that version, inside the global packages folder, in the file manager.                          |
| Show All Package Versions in File Explorer | Every package                                        | Shows the folder of the package. A package that was never downloaded has none, and that is said in a notification. |
| Show Advisory …                            | Each known vulnerability of a version the target has | Opens the advisory in the browser.                                                                                 |
| Show Package on NuGet.Org                  | A package that comes from nuget.org                  | Opens its page there.                                                                                              |
| Show Project Page, Show License Page       | A package that declares them                         | Opens the page in the browser.                                                                                     |
| Search Package with Google                 | Every package                                        | Searches for the name of the package.                                                                              |
| Toggle NuGet Info Expander                 | Every package                                        | Opens or closes **Info** in the details. Also **Ctrl+I**.                                                          |
| Toggle NuGet Dependencies Expander         | Every package                                        | Opens or closes **Frameworks and Dependencies** in the details. Also **Ctrl+D**.                                   |
| Copy Package Name to Clipboard             | Every package                                        | Also **Ctrl+C**, when no text is selected.                                                                         |

The three keys act on the selected package without the menu being open. On macOS, Cmd takes the place of Ctrl.

### Side bar controls

| Icon               | Name                                        | Description                                                                                                                       |
| ------------------ | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `cloud-download`   | Restore                                     | Restores the open solution with the engine chosen in `nuget.restore.engine`. See [Restore](backend-protocol.md#restore).          |
| `refresh`          | Refresh NuGet Packages and Clear the Caches | Reads the installed packages again and asks the feeds again for updates, search results and details, without the backend's cache. |
| `split-horizontal` | Show Details Below / on the Side            | Moves the details beside the lists or under them.                                                                                 |
| `sort-precedence`  | Sort                                        | The order of the installed list: packages with updates first, or alphabetical.                                                    |
| `settings-gear`    | NuGet Settings                              | Opens the settings of the editor, filtered to the extension's.                                                                    |
| `question`         | Help                                        | Opens this page.                                                                                                                  |

## Sources tab

The tab shows the package sources and the folders a `NuGet.config` can move. It works without a solution.

![The Sources tab, on the effective configuration](images/view-sources.png)

The list on the left has `[Effective NuGet.Config]`, which is every file combined, and then each configuration file NuGet reads. Selecting an entry shows it in three sub-tabs.

**Feeds** is a table of the feeds:

| Column or control | Description                                                                                                             |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Name, URL         | As declared. A feed can also be a folder.                                                                               |
| Allow insecure    | Whether an `http` feed may be used.                                                                                     |
| Enabled           | Whether the feed is used. A feed of a machine-wide file can be enabled and disabled even though the file is not edited. |
| Edit              | Opens the dialog below with the values of the feed.                                                                     |
| Remove            | Removes the feed. Nothing asks for confirmation.                                                                        |
| New feed (`+`)    | The last row. Opens the dialog below, empty.                                                                            |

Where a change is written depends on the entry selected on the left. From `[Effective NuGet.Config]`, a change goes to the file that declares the feed, and a new feed goes to the `NuGet.config` of the solution, which is created when it does not exist. From a file, changes go to that file. A file that cannot be written is read-only here, with a notice.

The dialog that adds or edits a feed has **Name**, **URL**, **User**, **Password**, **Enabled**, **Allow insecure connections** and **Disable TLS certificate validation**. The user and the password are stored in the editor's secret storage, as described in [Credentials](extension.md#credentials), and never written to a `NuGet.config`; leaving them empty keeps what is stored. They can only be given for an `http` or `https` feed. An error from the backend, such as a name that is already taken, is shown in the dialog, which stays open.

**Properties** shows the **Global packages folder** and the **Local packages folder**. Each has what the selected file declares, which can be typed or chosen with the folder button, and under it what NuGet ends up using, every file considered. Emptying a field removes the declaration. They are read-only in `[Effective NuGet.Config]` and in a file that cannot be written.

**Summary** is the effective configuration as text: the files that were combined, the feeds with what is set on each, the packages folders and the fallback folders. It can be selected and copied.

### Side bar controls

| Icon               | Name                             | Description                                                    |
| ------------------ | -------------------------------- | -------------------------------------------------------------- |
| `cloud-download`   | Restore                          | As in the [Packages tab](#side-bar-controls).                  |
| `refresh`          | Reload                           | Reads the configuration files again.                           |
| `split-horizontal` | Show Details Below / on the Side | Moves the sub-tabs beside the list of files or under it.       |
| `settings-gear`    | NuGet Settings                   | Opens the settings of the editor, filtered to the extension's. |
| `question`         | Help                             | Opens this page.                                               |

## Folders tab

NuGet keeps downloaded packages and what it fetched from the feeds in folders on disk, so that a restore does not download the same thing twice. The tab lists those folders, with the configuration folders beside them, says how much each holds and can empty the caches. It works without a solution.

![The Folders tab, with the sizes measured](images/view-folders.png)

| Column | Description                                                                                                                           |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| Title  | What the folder is: the global packages folder, the HTTP cache, the temporary folder, the fallback folders, the settings folders.     |
| Path   | Where it is.                                                                                                                          |
| Size   | `?` until it is measured, `…` while it is being measured, `—` when the folder does not exist, `failed` when it could not be measured. |

A click selects a folder; Ctrl or Cmd with a click selects several.

A measured size is remembered by the extension, for every workspace of the machine, and shown until it is measured again or thirty days have passed. Its tooltip says when it was measured.

Clearing deletes everything in the selected folders. It is offered only when every selected folder is a cache, and it is the one action of the view that asks for confirmation, in a dialog that lists the folders and their sizes. Packages are downloaded again when a restore needs them. Afterwards a notification of the editor says how much was freed and what could not be removed, usually because it is in use, and the cleared folders, with any folder that holds one of them, are measured again. A folder that could not be measured, opened or cleared says why above the table.

### Side bar controls

| Icon             | Name                     | Description                                                                |
| ---------------- | ------------------------ | -------------------------------------------------------------------------- |
| `cloud-download` | Restore                  | As in the [Packages tab](#side-bar-controls).                              |
| `refresh`        | Recalculate Folder Sizes | Measures every folder again, one after the other.                          |
| `folder-opened`  | Open Folder              | Shows the selected folder in the file manager. Needs exactly one selected. |
| `trash`          | Clear Selected Caches    | Empties the selected folders, after a confirmation.                        |
| `settings-gear`  | NuGet Settings           | Opens the settings of the editor, filtered to the extension's.             |
| `question`       | Help                     | Opens this page.                                                           |

## Log tab

The tab shows what NuGet and the backend said since the view was opened: the last 5,000 lines, coloured by level. It is shown even while the backend is starting or stopped, which is when it is most needed.

![The Log tab](images/view-log.png)

A line is `time|context|level| message`. The context is `NUGET` for the NuGet libraries and the external restore engines and `VSCODE` for the backend itself. The list stays at the end as lines arrive, until it is scrolled up; scrolling back to the end follows again.

### Toolbar controls

| Icon               | Name          | Description                                                                                                             |
| ------------------ | ------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `watch`            | Show Time     | Shows or hides the time of each line.                                                                                   |
| `symbol-namespace` | Show Context  | Shows or hides where each line comes from.                                                                              |
| `tag`              | Show Level    | Shows or hides the level of each line.                                                                                  |
| `word-wrap`        | Soft-Wrap     | Wraps long lines.                                                                                                       |
| `arrow-down`       | Scroll to End | Goes to the newest line and follows new ones.                                                                           |
| `clear-all`        | Clear All     | Empties the list.                                                                                                       |
|                    | Level         | Chooses which levels are shown; any number of them. Independent of `nuget.log.level`, which governs the output channel. |

### Side bar controls

| Icon             | Name           | Description                                                    |
| ---------------- | -------------- | -------------------------------------------------------------- |
| `cloud-download` | Restore        | As in the [Packages tab](#side-bar-controls).                  |
| `refresh`        | Reload         | Empties the list; new lines keep arriving.                     |
| `settings-gear`  | NuGet Settings | Opens the settings of the editor, filtered to the extension's. |
| `question`       | Help           | Opens this page.                                               |

## Compared with Rider

The view is modelled on the NuGet window of JetBrains Rider. Some of what that window has is not here:

- The Package Manager Console is not a tab of the view: the **PMC** button opens it as a terminal of the editor. It has no Entity Framework Core commands. See [Package Manager Console](package-manager-console.md#what-is-not-here).
- There is no button that upgrades every package of the solution at once; ticking every package in **Packages to Update** and pressing **Update** does the same.
- The context menu of a package has no documentation popup, no assembly explorer and no search for the code that depends on it.
- Nothing offers to move a vulnerable package to its nearest safe version; the list of versions shows which ones are affected.
- Restore has no "force" variant in the view; `Update-Package -Reinstall`, in the console, is one.
- The available packages are shown in the order the feeds return them.
