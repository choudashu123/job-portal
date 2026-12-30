// Stateless MV3 service worker — no global state; uses chrome.storage.local only.

const MENU_FILL_APP = "jp-fill-application";
const MENU_CLIP_JOB = "jp-clip-job";

async function registerContextMenus() {
  try {
    await chrome.contextMenus.removeAll();
    chrome.contextMenus.create({
      id: MENU_FILL_APP,
      title: "JobPortal: Auto-fill application form",
      contexts: ["page", "editable"],
    });
    chrome.contextMenus.create({
      id: MENU_CLIP_JOB,
      title: "JobPortal: Clip job posting",
      contexts: ["page"],
    });
  } catch (err) {
    console.error("Failed to create context menus:", err);
  }
}

async function flashBadge(text, color) {
  try {
    await chrome.action.setBadgeText({ text });
    await chrome.action.setBadgeBackgroundColor({ color });
    await chrome.alarms.clear("clear-badge");
    // Fallback timeout is avoided; use alarms API for MV3 safety if available,
    // otherwise clear on next interaction.
    if (chrome.alarms) {
      chrome.alarms.create("clear-badge", { delayInMinutes: 0.5 });
    }
  } catch {
    // Badge updates are non-fatal
  }
}

chrome.runtime.onInstalled.addListener(() => {
  registerContextMenus();
});

if (chrome.alarms) {
  chrome.alarms.onAlarm.addListener(async (alarm) => {
    if (alarm.name === "clear-badge") {
      await chrome.action.setBadgeText({ text: "" });
    }
  });
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab?.id) return;
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content/autofill.js"],
    });

    if (info.menuItemId === MENU_FILL_APP) {
      const { seekerProfile = null } = await chrome.storage.local.get("seekerProfile");
      if (!seekerProfile || !seekerProfile.fullName) {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => globalThis.__jobPortalAutofill?.showToast("Save your profile in the JobPortal QuickFill popup first.", true),
        });
        await flashBadge("!", "#b91c1c");
        return;
      }
      const [res] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: (profile) => globalThis.__jobPortalAutofill?.fillApplication(profile),
        args: [seekerProfile],
      });
      const count = res?.result?.filledCount ?? 0;
      await flashBadge(count > 0 ? String(count) : "0", count > 0 ? "#047857" : "#64748b");
    } else if (info.menuItemId === MENU_CLIP_JOB) {
      const [res] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => globalThis.__jobPortalAutofill?.extractJobClip(),
      });
      const clip = res?.result;
      if (clip?.title) {
        const { clippedJobs = [] } = await chrome.storage.local.get("clippedJobs");
        const next = [clip, ...clippedJobs.filter((j) => j.url !== clip.url)].slice(0, 50);
        await chrome.storage.local.set({ clippedJobs: next });
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: (title) => globalThis.__jobPortalAutofill?.showToast(`Clipped: ${title}`),
          args: [clip.title],
        });
        await flashBadge("OK", "#1d4ed8");
      }
    }
  } catch (err) {
    console.error("Context menu action failed:", err);
    await flashBadge("ERR", "#b91c1c");
  }
});
