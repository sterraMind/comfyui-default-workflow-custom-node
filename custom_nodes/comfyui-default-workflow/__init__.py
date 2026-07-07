"""
ComfyUI Custom Node: Default Workflow Manager

Provides a backend API endpoint that returns the configured default workflow.
The frontend extension (default-workflow-custom-node.js) calls this API to load the workflow.

Installation:
  1. Copy this directory to ComfyUI/custom_nodes/comfyui-default-workflow/
  2. Restart ComfyUI

API Endpoints:
  GET  /default-workflow/config          Returns current configuration
  GET  /default-workflow                 Returns the workflow JSON
  PUT  /default-workflow/config          Update configuration
  DELETE /default-workflow/config        Disable auto-load
"""

import json
import os
import logging
from aiohttp import web

logger = logging.getLogger("comfyui-default-workflow")

DEFAULT_CONFIG = {
    "enabled": True,
    "path": "/user/default/workflows/default.json",
    "label": "Default Workflow",
}


def get_config_path():
    """Locate config file under user/default/ in ComfyUI root."""
    base = os.path.dirname(os.path.dirname(os.path.dirname(__file__)))
    user_dir = os.path.join(base, "user", "default")
    os.makedirs(user_dir, exist_ok=True)
    return os.path.join(user_dir, "default_workflow_config.json")


def load_config():
    path = get_config_path()
    if os.path.exists(path):
        try:
            with open(path, encoding="utf-8") as f:
                loaded = json.load(f)
            return {**DEFAULT_CONFIG, **loaded}
        except (json.JSONDecodeError, IOError):
            pass
    return dict(DEFAULT_CONFIG)


def save_config(config):
    path = get_config_path()
    try:
        with open(path, "w", encoding="utf-8") as f:
            json.dump(config, f, indent=2, ensure_ascii=False)
        return True
    except IOError as e:
        logger.error("Failed to save config: %s", e)
        return False


def resolve_workflow_path(relative_path):
    """Resolve a path relative to ComfyUI root or user/default/workflows/."""
    base = os.path.dirname(os.path.dirname(os.path.dirname(__file__)))

    if relative_path.startswith("/"):
        resolved = os.path.join(base, relative_path.lstrip("/"))
        if os.path.exists(resolved):
            return resolved
        return resolved

    candidates = [
        os.path.join(base, "user", "default", "workflows", relative_path),
        os.path.join(base, relative_path),
    ]
    for c in candidates:
        if os.path.exists(c):
            return c
    return candidates[0]


def setup_routes(app):
    router = web.RouteTableDef()

    @router.get("/default-workflow/config")
    async def get_config(request):
        return web.json_response(load_config())

    @router.get("/default-workflow")
    async def get_workflow(request):
        config = load_config()
        if not config.get("enabled", True):
            return web.json_response({"error": "Default workflow is disabled"}, status=404)

        wf_path = resolve_workflow_path(config.get("path", ""))
        if not os.path.exists(wf_path):
            return web.json_response(
                {"error": f"Workflow file not found: {wf_path}"}, status=404
            )

        try:
            with open(wf_path, encoding="utf-8") as f:
                workflow = json.load(f)
            return web.json_response(workflow)
        except (json.JSONDecodeError, IOError) as e:
            return web.json_response({"error": str(e)}, status=500)

    @router.put("/default-workflow/config")
    async def update_config(request):
        try:
            body = await request.json()
        except json.JSONDecodeError:
            return web.json_response({"error": "Invalid JSON"}, status=400)

        config = load_config()
        if "enabled" in body:
            config["enabled"] = bool(body["enabled"])
        if "path" in body:
            resolved = resolve_workflow_path(body["path"])
            if not os.path.exists(resolved):
                return web.json_response(
                    {"error": f"Workflow file not found: {resolved}"}, status=400
                )
            config["path"] = body["path"]
        if "label" in body:
            config["label"] = str(body["label"])

        if save_config(config):
            return web.json_response({"success": True, "config": config})
        return web.json_response({"error": "Failed to save config"}, status=500)

    @router.delete("/default-workflow/config")
    async def disable_config(request):
        config = load_config()
        config["enabled"] = False
        if save_config(config):
            return web.json_response({"success": True, "enabled": False})
        return web.json_response({"error": "Failed to save config"}, status=500)

    app.add_routes(router)


from server import PromptServer

AIOHTTP_APP = None


@PromptServer.instance.app.on_startup.append
async def register(_app):
    global AIOHTTP_APP
    AIOHTTP_APP = _app
    setup_routes(AIOHTTP_APP)
    logger.info("DefaultWorkflow custom node routes registered.")


NODE_CLASS_MAPPINGS = {}
NODE_DISPLAY_NAME_MAPPINGS = {}
