# ComfyUI Default Workflow Manager (Custom Node + Extension)

A full-stack solution for managing a configurable default workflow in ComfyUI. This package includes both a backend Custom Node (Python) that exposes a configuration API, and a frontend extension that loads the workflow via that API.

## Components

| Component | Purpose |
|-----------|---------|
| `custom_nodes/comfyui-default-workflow/__init__.py` | Backend API — serves config and workflow JSON |
| `web/js/default-workflow-custom-node.js` | Frontend extension — calls the backend API |
| `web/js/default-workflow.js` | Standalone variant — load from a static file instead of the API |

## Architecture

```
Browser (ComfyUI frontend)
    │
    ├── default-workflow-custom-node.js
    │       │
    │       ├── GET /default-workflow/config  ──── Custom Node API
    │       │       └── { enabled, path, label }
    │       │
    │       └── GET /default-workflow  ─────────── Custom Node API
    │               └── <workflow JSON>
    │
    └── app.loadGraphData(workflow)  ────────── ComfyUI native
```

## Installation

1. Copy the `custom_nodes/comfyui-default-workflow/` directory into your ComfyUI installation:

   ```
   ComfyUI/
   └── custom_nodes/
       └── comfyui-default-workflow/
           └── __init__.py
   ```

2. Copy the frontend extension into ComfyUI:

   ```
   ComfyUI/
   └── web/
       └── js/
           └── default-workflow-custom-node.js
   ```

3. Restart ComfyUI. The API endpoints are registered automatically on server startup.

## API Reference

### `GET /default-workflow/config`

Returns the current default workflow configuration.

**Response:**
```json
{
  "enabled": true,
  "path": "/user/default/workflows/default.json",
  "label": "My Default Workflow"
}
```

### `GET /default-workflow`

Returns the workflow JSON directly.

**Response:** `<workflow JSON object>` or:
```json
{ "error": "Default workflow is disabled" }  // 404
{ "error": "Workflow file not found" }        // 404
```

### `PUT /default-workflow/config`

Update the configuration at runtime.

**Request body:**
```json
{
  "path": "/user/default/workflows/another-workflow.json",
  "enabled": true,
  "label": "Updated Label"
}
```

### `DELETE /default-workflow/config`

Disable auto-load without removing the configuration.

**Response:**
```json
{ "success": true, "enabled": false }
```

## Configuration Persistence

The Custom Node persists configuration to:

```
ComfyUI/user/default/default_workflow_config.json
```

This file is created on first save and survives restarts. You can edit it manually:

```json
{
  "enabled": true,
  "path": "/user/default/workflows/default.json",
  "label": "Default Workflow"
}
```

## Frontend Extension Behavior

`default-workflow-custom-node.js`:

1. Calls `GET /default-workflow/config` on startup.
2. If `enabled` is `false`, it silently skips loading.
3. If enabled, calls `GET /default-workflow` to fetch the workflow JSON.
4. Calls `app.loadGraphData(workflow)` to render it in ComfyUI.
5. Sets a `localStorage` flag to prevent re-loading within the same session.
6. If the user clears the canvas manually, the flag resets and the default loads again.

## Switching Default Workflows

### Via API (runtime)

```bash
curl -X PUT http://<comfyui-host>:8188/default-workflow/config \
  -H "Content-Type: application/json" \
  -d '{"path": "/user/default/workflows/new-workflow.json", "enabled": true}'
```

### Via config file (static)

Edit `user/default/default_workflow_config.json` and restart ComfyUI:

```json
{
  "enabled": true,
  "path": "/user/default/workflows/new-workflow.json",
  "label": "New Default"
}
```

### Via frontend config (quick switch)

Edit `CONFIG.DEFAULT_WORKFLOW_URL` in `default-workflow.js`:

```javascript
const CONFIG = {
    DEFAULT_WORKFLOW_URL: "/user/default/workflows/new-workflow.json",
    // ...
};
```

## Comparison with Solution A (Pure Extension)

| Feature | Solution A (Pure Extension) | Solution B (Custom Node + Extension) |
|---------|---------------------------|--------------------------------------|
| Backend API | None | Yes — `/default-workflow/*` |
| Runtime config switch | No (edit JS or restart) | Yes — `PUT /default-workflow/config` |
| Persistence | None (frontend-only) | `default_workflow_config.json` |
| Multiple workflows | No | Yes (via API) |
| Setup complexity | Minimal | Moderate |
| Uses Custom Node | No | Yes |
| Upgrade safety | High | High (isolated node) |

## File Layout

```
comfyui-default-workflow-custom-node/
├── custom_nodes/
│   └── comfyui-default-workflow/
│       └── __init__.py          ← Backend Custom Node
└── web/
    └── js/
        ├── default-workflow-custom-node.js   ← Frontend extension (API mode)
        └── default-workflow.js               ← Frontend extension (static file mode)
```
