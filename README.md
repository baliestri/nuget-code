# NuGet Manager for VS Code

[![Visual Studio Marketplace version](https://badgen.net/vs-marketplace/v/baliestri.nuget-code?label=VS%20Marketplace&color=0078d4&icon=https://code.visualstudio.com/favicon.ico)](https://marketplace.visualstudio.com/items?itemName=baliestri.nuget-code)
[![Open VSX version](https://badgen.net/open-vsx/version/baliestri/nuget-code?label=Open%20VSX&color=a60ee5&icon=https://open-vsx.org/favicon.ico)](https://open-vsx.org/extension/baliestri/nuget-code)

Manage the NuGet packages of a .NET solution without leaving the editor: see what is installed and what has updates, search the feeds, install, update and remove packages per project, edit package sources and clear the NuGet caches. The view is modelled on the NuGet window of **JetBrains Rider**, and a native .NET backend built on the NuGet client libraries does the work, so the answers are the ones `dotnet` itself would give.

Install it from the [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=baliestri.nuget-code) or [Open VSX](https://open-vsx.org/extension/baliestri/nuget-code), or search for **NuGet Manager for VS Code** in the Extensions view. Version 3 is a rewrite: it replaces version 2 and works differently.

## What it looks like

![NuGet Manager for VS Code in action](wiki/images/preview.gif)

| Packages                                                                                             | Sources                                                                                   |
| :--------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------- |
| <img src="wiki/images/view-packages.png" alt="The Packages tab with a package selected" width="460"> | <img src="wiki/images/view-sources.png" alt="The Sources tab with the feeds" width="460"> |

| Folders                                                                                            | Log                                                                |
| :------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------- |
| <img src="wiki/images/view-folders.png" alt="The Folders tab with the measured sizes" width="460"> | <img src="wiki/images/view-log.png" alt="The Log tab" width="460"> |

The preview above shows the extension in VS Code; the screenshots below were taken from the development page of the view, with sample data. Every tab and control is described in [NuGet view](wiki/nuget-view.md).

## What it does

- **Packages.** The installed packages of the whole solution or of one project, the ones with a newer version, and a search of the feeds. Install, change version and remove per project, or update several packages at once. A click applies the change; nothing asks first.
- **Transitive packages and known vulnerabilities.** The packages that come with the ones you reference are listed too, and any package with a known vulnerability, as the feeds publish them, is marked, with the advisories one click away.
- **Package Manager Console.** A PowerShell terminal with `Get-Package`, `Find-Package`, `Install-Package`, `Update-Package`, `Uninstall-Package` and `Sync-Package` for the open solution, with a default project you choose from a list.
- **Sources.** The feeds of every `NuGet.config` NuGet reads, and of all of them combined: add, edit, enable, disable and remove. The global and local packages folders.
- **Folders.** Where NuGet keeps packages and caches, how much each folder holds, and a way to clear the caches.
- **Log.** What NuGet and the backend are doing, as it happens.
- **Restore** with three engines: inside the backend, through MSBuild, or with `dotnet restore`.
- **Central package management**, `Directory.Build.props`, version properties and `VersionOverride` are understood: a version is changed where it is declared.
- **Update policies and metadata.** Control update suggestions per package with `UpdatePolicy` (`All | Minor | Patch | None`), `UpdateMinAge`, `UpdateGroup` and `UpdateNote` on `PackageReference` or `PackageVersion` (see [NuGet view](wiki/nuget-view.md)).
- **Private feeds.** Credentials are asked for when a feed needs them and kept in the editor's secret storage, never in a `NuGet.config`.

## Requirements

- Visual Studio Code 1.100 or newer, or an editor built from it, such as VSCodium.
- A .NET SDK. The extension looks for `dotnet` in the `nuget.dotnetPath` setting, then in `DOTNET_ROOT`, then on `PATH`. Without one it can list sources and search packages, but cannot open a solution.
- A trusted workspace: reading projects runs MSBuild, which executes code from the repository.
- For the Package Manager Console only, PowerShell 7.6 or newer. When there is none, the extension offers to install it as a .NET tool.

The backend is a native executable, so the extension is packaged for each platform:

| Package                      | Platform                        |
| :--------------------------- | :------------------------------ |
| `win32-x64`, `win32-arm64`   | Windows                         |
| `linux-x64`, `linux-arm64`   | Linux with glibc                |
| `alpine-x64`, `alpine-arm64` | Linux with musl, such as Alpine |
| `darwin-x64`, `darwin-arm64` | macOS                           |

It runs where the workspace is: with Remote SSH, WSL or a container, the backend runs beside the files and `dotnet`.

## Use it

Open a folder that has a solution or a project. The extension starts its backend, opens the solution it finds, or the one used last when there are several, and restores it. The **NuGet** item of the status bar says what the backend is doing; the **NuGet** tab of the panel is the view.

| To                       | Do                                                                             |
| :----------------------- | :----------------------------------------------------------------------------- |
| Open the view            | Select **NuGet** in the panel, or run **NuGet: Open**.                         |
| Work on another solution | Run **NuGet: Select Solution**, or click the solution's name in the view.      |
| Update several packages  | Tick them under **Packages to Update** and press **Update**.                   |
| Install a package        | Find it in **Discover**, pick a version, press `+` beside a project.           |
| Add a private feed       | **Sources**, then the `+` of the last row; the user and password are optional. |
| Free disk space          | **Folders**, select the caches, **Clear Selected Caches**.                     |
| Use cmdlets instead      | **PMC** in the view, or run **NuGet: Open Package Manager Console**.           |

## Troubleshooting

| What you see                                          | What to check                                                                                                                                |
| :---------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------- |
| The status bar says **NuGet: stopped**                | Click it to restart the backend, and read the **Log** tab or the **NuGet** output channel for why it stopped.                                |
| "The .NET SDK was not found"                          | Install an SDK, or point `nuget.dotnetPath` at `dotnet`.                                                                                     |
| The Packages tab asks to select a solution            | The workspace has several solutions and none was used before. Select one; it is remembered.                                                  |
| A package carries a warning                           | It is not restored in some project. Press **Restore**, then read the log if it fails.                                                        |
| A private feed fails and nothing asks for credentials | A prompt was cancelled, which stops the asking for that server. Run **NuGet: Clear Saved Credentials** and try again.                        |
| An update changed more projects than expected         | The version is shared, in `Directory.Packages.props` or a property. The notification that follows the update says which projects it reached. |
| Restore fails only with the embedded engine           | Set `nuget.restore.engine` to `console` or `msbuild`.                                                                                        |

## Documentation

- [NuGet view](wiki/nuget-view.md): every tab and control.
- [Package Manager Console](wiki/package-manager-console.md): the cmdlets, the default project and which PowerShell runs them.
- [Extension](wiki/extension.md): activation, solution selection, settings, credentials, what happens when the backend stops.
- [Backend protocol](wiki/backend-protocol.md): the JSON-RPC methods the backend answers and how it edits project files.
- [Changelog](CHANGELOG.md).

## Build from source

With Node.js, pnpm and the .NET 10 SDK:

```powershell
pnpm install
pnpm package win32-x64
```

The second command publishes the backend with NativeAOT and writes `release-artifacts/nuget-code-win32-x64-<version>.vsix`, which **Extensions: Install from VSIX...** installs. Use the target of your own system: NativeAOT does not compile from one operating system to another. Tests, the development page of the view and the conventions of the repository are in [CONTRIBUTING.md](CONTRIBUTING.md).

## Acknowledgments

- The view follows the NuGet window of [JetBrains Rider](https://www.jetbrains.com/rider/). This project is not affiliated with JetBrains.
- [NuGet.Client](https://github.com/NuGet/NuGet.Client) supplies the libraries the backend is built on.
- The icons of the view are [codicons](https://github.com/microsoft/vscode-codicons).

## License

NuGet Manager for VS Code is licensed under the [zlib/libpng License](LICENSE.md).
