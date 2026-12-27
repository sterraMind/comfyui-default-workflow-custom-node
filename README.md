# ComfyUI Default Workflow Manager

Auto-load a default workflow when ComfyUI starts. A small backend custom node
exposes two read-only API endpoints, and a frontend extension calls them on
startup to load a workflow from your `user/default/workflows/` directory.

## How it works

1. The custom node scans `ComfyUI/user/default/workflows/` and serves the
   workflow list and file contents through two HTTP endpoints.
2. The frontend extension (`web/default-workflow.js`) runs once per browser
   session, reads the user settings, fetches the workflow, and loads it into
   the canvas with `app.handleFile()`.
3. A `localStorage` flag prevents repeated loading within the same session.

## Repository layout

```
.
├── __init__.py              # Custom node entry: registers the API routes
├── web/
│   └── default-workflow.js  # Frontend extension (served via WEB_DIRECTORY)
├── pyproject.toml           # Package metadata (required by Comfy Registry)
├── requirements.txt         # Python dependencies
└── README.md
```

## Installation

Copy (or clone) this repository into your ComfyUI custom nodes directory:

```
ComfyUI/
└── custom_nodes/
    └── comfyui-default-workflow/
        ├── __init__.py
        └── web/
            └── default-workflow.js
```

Restart ComfyUI. The routes are registered automatically on startup
(`WEB_DIRECTORY = "./web"` makes ComfyUI serve the frontend extension).

## Settings

Configured in ComfyUI's settings panel (gear icon):

| Setting | Type | Default | Meaning |
|---------|------|---------|---------|
| `Comfy.DefaultWorkflow.Enabled` | boolean | `true` | Master switch for auto-loading |
| `Comfy.DefaultWorkflow.Filename` | text | `""` | Workflow filename to load; empty means auto-detect (first file) |

## API reference

### `GET /default-workflow/list`

Returns the names of all `.json` workflow files in `user/default/workflows/`,
sorted alphabetically.

```json
["workflow-a.json", "workflow-b.json"]
```

### `GET /default-workflow/load`

Returns the workflow JSON. Query parameter `name` is optional; without it the
first file (alphabetically) is used.

| Status | Body |
|--------|------|
| 200 | Workflow JSON object |
| 400 | `{"error": "Invalid filename"}` (path traversal attempt) |
| 404 | `{"error": "No workflow files found"}` (no `name` and none exist) or `{"error": "Workflow not found: <name>"}` |
| 500 | `{"error": "<details>"}` (file read or JSON parse error) |

Example:

```bash
curl "http://<comfyui-host>:8188/default-workflow/load?name=workflow-a.json"
```

## Frontend behavior

`web/default-workflow.js` registers the extension `Comfy.DefaultWorkflow`:

1. Skips loading if the session flag `Comfy.DefaultWorkflow.Loaded` is set in
   `localStorage`, or if the `Enabled` setting is `false`.
2. Waits 800 ms, then requests `/default-workflow/load` (with `?name=` when a
   filename is configured).
3. Wraps the response in a `File` — when no filename is configured it first
   calls `/default-workflow/list` to pick a display name — and calls
   `app.handleFile()` so the workflow title displays correctly.
4. Retries up to 3 times (1 s apart) on failure, then gives up.

Clearing the canvas does not reset the flag; reload the page to trigger
another auto-load.

## Publishing to ComfyUI-Manager

ComfyUI-Manager discovers custom nodes through its curated list. To get listed:

1. Push this repository to GitHub (public).
2. Fork `Comfy-Org/ComfyUI-Manager`, add an entry to `custom-node-list.json`,
   and open a pull request:

```json
{
  "author": "<your-github-handle>",
  "title": "ComfyUI Default Workflow",
  "reference": "https://github.com/<your-github-handle>/comfyui-default-workflow",
  "files": ["https://github.com/<your-github-handle>/comfyui-default-workflow"],
  "install_type": "git-clone",
  "description": "Auto-load a default workflow on ComfyUI startup."
}
```

3. Before submitting, select `Use local DB` in the Manager and confirm the
   list loads without JSON errors in the *Install Custom Nodes* dialog.

For the official Comfy Registry route (publisher account, API key, GitHub
Action publishing), see the `pyproject.toml` `[tool.comfy]` section and the
Comfy Registry documentation.

## License

MIT (see `pyproject.toml`).