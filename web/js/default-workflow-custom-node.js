/**
 * Default Workflow Extension — calls the Custom Node backend API.
 *
 * Installation:
 *   1. Ensure custom_nodes/comfyui-default-workflow/ is installed.
 *   2. Copy this file to ComfyUI/web/js/default-workflow-custom-node.js
 *   3. Restart ComfyUI or reload the page.
 *
 * Configure via Settings > Comfy > Default Workflow.
 */

import { app } from "../../scripts/app.js";

const API_BASE = "/default-workflow";
const CONFIG = {
    STORAGE_KEY: "Comfy.DefaultWorkflow.Loaded",
    LOAD_DELAY_MS: 800,
    MAX_RETRIES: 3,
    RETRY_DELAY_MS: 1000,
};

async function apiFetch(path, options) {
    const resp = await fetch(`${API_BASE}${path}`, options);
    return resp;
}

async function updateBackendSetting(key, value) {
    try {
        await apiFetch("/config", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ [key]: value }),
        });
    } catch (_) {}
}

function shouldSkipLoad() {
    try {
        return localStorage.getItem(CONFIG.STORAGE_KEY) === "true";
    } catch (_) {
        return false;
    }
}

function markAsLoaded() {
    try {
        localStorage.setItem(CONFIG.STORAGE_KEY, "true");
    } catch (_) {}
}

async function fetchWorkflow() {
    const cfgRes = await apiFetch("/config");
    if (!cfgRes.ok) return null;
    const cfg = await cfgRes.json();
    if (!cfg.enabled) return null;

    const wfRes = await apiFetch("");
    if (!wfRes.ok) return null;
    return wfRes.json();
}

async function loadDefaultWorkflow(retries = 0) {
    if (shouldSkipLoad()) return;

    try {
        const workflow = await fetchWorkflow();
        if (!workflow || typeof workflow !== "object") {
            throw new Error("Invalid or missing workflow");
        }
        await app.loadGraphData(workflow);
        markAsLoaded();
        console.log("[DefaultWorkflow.CustomNode] Loaded via backend API.");
    } catch (error) {
        console.warn(
            `[DefaultWorkflow.CustomNode] Attempt ${retries + 1} failed:`,
            error.message
        );
        if (retries < CONFIG.MAX_RETRIES) {
            await new Promise((r) => setTimeout(r, CONFIG.RETRY_DELAY_MS));
            return loadDefaultWorkflow(retries + 1);
        }
        console.error("[DefaultWorkflow.CustomNode] All retries exhausted.");
    }
}

function getSetting(key) {
    try {
        return app.ui?.settings?.getSettingValue(key);
    } catch (_) {
        return undefined;
    }
}

app.registerExtension({
    name: "Comfy.DefaultWorkflow.CustomNode",

    settings: [
        {
            id: "Comfy.DefaultWorkflow.Enabled",
            name: "Auto-load default workflow",
            type: "boolean",
            defaultValue: true,
            onChange: (value) => updateBackendSetting("enabled", value),
        },
        {
            id: "Comfy.DefaultWorkflow.Url",
            name: "Default workflow path",
            type: "text",
            defaultValue: "default.json",
            onChange: (value) =>
                updateBackendSetting(
                    "path",
                    `/user/default/workflows/${value}`
                ),
        },
    ],

    async setup() {
        const enabled = getSetting("Comfy.DefaultWorkflow.Enabled");
        if (enabled === false) {
            console.log("[DefaultWorkflow.CustomNode] Disabled by setting.");
            return;
        }

        await apiFetch("/config", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ enabled: true }),
        }).catch(() => {});

        const comfyApp = app;
        if (!comfyApp) return;

        const orig = comfyApp.loadGraphData?.bind(comfyApp);
        if (orig) {
            comfyApp.loadGraphData = async function (data) {
                const result = await orig(data);
                const empty =
                    !data ||
                    ((!data.nodes || data.nodes.length === 0) &&
                        (!data.groups || data.groups.length === 0));
                if (empty) {
                    try {
                        localStorage.removeItem(CONFIG.STORAGE_KEY);
                    } catch (_) {}
                    setTimeout(() => loadDefaultWorkflow(), CONFIG.LOAD_DELAY_MS);
                }
                return result;
            };
        }

        [CONFIG.LOAD_DELAY_MS, CONFIG.LOAD_DELAY_MS * 3, CONFIG.LOAD_DELAY_MS * 6]
            .forEach((d) => setTimeout(() => loadDefaultWorkflow(), d));

        console.log("[DefaultWorkflow.CustomNode] Extension initialized.");
    },
});
