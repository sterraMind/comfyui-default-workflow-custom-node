/**
 * Default Workflow Extension — calls the Custom Node backend API.
 *
 * Installation:
 *   1. Ensure custom_nodes/comfyui-default-workflow/ is installed.
 *   2. Copy this file to ComfyUI/web/js/default-workflow-custom-node.js
 *   3. Restart ComfyUI or reload the page.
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
    return fetch(`${API_BASE}${path}`, options);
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
            defaultValue: "印花提取-最终版.json",
            onChange: (value) =>
                updateBackendSetting(
                    "path",
                    `/user/default/workflows/${value}`
                ),
        },
    ],

    async setup() {
        console.log("[DefaultWorkflow.CustomNode] initializing...");

        const enabled = getSetting("Comfy.DefaultWorkflow.Enabled");
        if (enabled === false) {
            console.log("[DefaultWorkflow.CustomNode] Disabled by setting.");
            return;
        }

        if (localStorage.getItem(CONFIG.STORAGE_KEY)) {
            console.log("[DefaultWorkflow.CustomNode] already loaded this session.");
            return;
        }

        const tryLoad = async (retries = 0) => {
            try {
                // Fetch config to get label, then fetch workflow
                const cfgRes = await apiFetch("/config");
                if (!cfgRes.ok) throw new Error("Config API returned " + cfgRes.status);
                const cfg = await cfgRes.json();
                if (!cfg.enabled) {
                    console.log("[DefaultWorkflow.CustomNode] Disabled by backend config.");
                    return;
                }

                const wfRes = await apiFetch("");
                if (!wfRes.ok) throw new Error("Workflow API returned " + wfRes.status);
                const data = await wfRes.json();
                if (!data || typeof data !== "object")
                    throw new Error("Invalid workflow data");

                // Use handleFile to load with proper filename in title
                const filename = cfg.label + ".json";
                const blob = new Blob([JSON.stringify(data)], {type: "application/json"});
                const file = new File([blob], filename, {type: "application/json"});
                await app.handleFile(file);

                localStorage.setItem(CONFIG.STORAGE_KEY, "true");
                console.log("[DefaultWorkflow.CustomNode] loaded:", filename);
            } catch (err) {
                console.warn("[DefaultWorkflow.CustomNode] attempt", retries + 1, "failed:", err.message);
                if (retries < CONFIG.MAX_RETRIES) {
                    await new Promise((r) => setTimeout(r, CONFIG.RETRY_DELAY_MS));
                    return tryLoad(retries + 1);
                }
                console.error("[DefaultWorkflow.CustomNode] all retries exhausted.");
            }
        };

        setTimeout(() => tryLoad(), CONFIG.LOAD_DELAY_MS);

        // Also try at staggered intervals
        setTimeout(() => {
            if (!localStorage.getItem(CONFIG.STORAGE_KEY)) tryLoad();
        }, CONFIG.LOAD_DELAY_MS * 3);

        console.log("[DefaultWorkflow.CustomNode] Extension initialized.");
    },
});
