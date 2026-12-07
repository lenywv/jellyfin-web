import inputManager from './inputManager';
import focusManager from '../components/focusManager';
import scrollManager from '../components/scrollManager';
import browser from './browser';
import appSettings from './settings/appSettings';
import layoutManager from '../components/layoutManager';
import dom from '../utils/dom';
import Events from '../utils/events.ts';

const POINTER_FOCUS_FRESHNESS_MS = 250;
const INTERACTIVE_INPUT_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

const self = {};

let lastMouseInputTime = new Date().getTime();
let lastPointerMoveTime = 0;
let isMouseIdle;

function mouseIdleTime() {
    return new Date().getTime() - lastMouseInputTime;
}

function notifyApp() {
    inputManager.notifyMouseMove();
}

function removeIdleClasses() {
    const classList = document.body.classList;

    classList.remove('mouseIdle');
    classList.remove('mouseIdle-tv');
}

function addIdleClasses() {
    const classList = document.body.classList;

    classList.add('mouseIdle');

    if (layoutManager.tv) {
        classList.add('mouseIdle-tv');
    }
}

export function showCursor() {
    if (isMouseIdle) {
        isMouseIdle = false;
        removeIdleClasses();
        Events.trigger(self, 'mouseactive');
    }
}

export function hideCursor() {
    if (!isMouseIdle) {
        isMouseIdle = true;
        addIdleClasses();
        Events.trigger(self, 'mouseidle');
    }
}

function isEditingFormControl() {
    const active = document.activeElement;
    if (!active) {
        return false;
    }

    return INTERACTIVE_INPUT_TAGS.has(active.tagName) || Boolean(active.isContentEditable);
}

function focusElementFromPointer(target) {
    if (!target || isMouseIdle || isEditingFormControl()) {
        return;
    }

    const parent = focusManager.focusableParent(target);
    if (!parent || parent === document.activeElement) {
        return;
    }

    if (!focusManager.isFocusable(parent) || !focusManager.isCurrentlyFocusable(parent)) {
        return;
    }

    scrollManager.setFocusScrollSuspended(true);
    try {
        focusManager.focus(parent);
    } finally {
        scrollManager.setFocusScrollSuspended(false);
    }
}

let lastPointerMoveData;
function onPointerMove(e) {
    const pointerType = e.pointerType || (layoutManager.mobile ? 'touch' : 'mouse');
    if (pointerType !== 'mouse') {
        return;
    }

    const eventX = e.screenX || e.clientX;
    const eventY = e.screenY || e.clientY;

    // if coord don't exist how could it move
    if (typeof eventX === 'undefined' && typeof eventY === 'undefined') {
        return;
    }

    const obj = lastPointerMoveData;
    if (!obj) {
        lastPointerMoveData = {
            x: eventX,
            y: eventY
        };
        return;
    }

    // if coord are same, it didn't move
    if (Math.abs(eventX - obj.x) < 10 && Math.abs(eventY - obj.y) < 10) {
        return;
    }

    obj.x = eventX;
    obj.y = eventY;

    const now = new Date().getTime();
    lastMouseInputTime = now;
    lastPointerMoveTime = now;
    notifyApp();

    showCursor();

    if (enableFocusWithMouse()) {
        focusElementFromPointer(e.target);
    }
}

function onPointerEnter(e) {
    const pointerType = e.pointerType || (layoutManager.mobile ? 'touch' : 'mouse');

    if (pointerType === 'mouse' && !isMouseIdle && (new Date().getTime() - lastPointerMoveTime) <= POINTER_FOCUS_FRESHNESS_MS) {
        focusElementFromPointer(e.target);
    }
}

function onCursorStateChange(e) {
    if (e.detail?.visibility === false) {
        lastPointerMoveData = null;
        lastPointerMoveTime = 0;
        hideCursor();
    } else if (e.detail?.visibility === true) {
        lastMouseInputTime = new Date().getTime();
        showCursor();
    }
}

function onKeyDown() {
    if (enableFocusWithMouse()) {
        lastPointerMoveData = null;
        lastPointerMoveTime = 0;
        hideCursor();
    }
}

function enableFocusWithMouse() {
    if (!layoutManager.tv || !appSettings.enablePointerFocus()) {
        return false;
    }

    return !!browser.tv;
}

function onMouseInterval() {
    if (!isMouseIdle && mouseIdleTime() >= 5000) {
        hideCursor();
    }
}

let mouseInterval;
function startMouseInterval() {
    if (!mouseInterval) {
        mouseInterval = setInterval(onMouseInterval, 5000);
    }
}

function stopMouseInterval() {
    const interval = mouseInterval;

    if (interval) {
        clearInterval(interval);
        mouseInterval = null;
    }

    removeIdleClasses();
}

function initMouse() {
    stopMouseInterval();

    /* eslint-disable-next-line compat/compat */
    dom.removeEventListener(document, (window.PointerEvent ? 'pointermove' : 'mousemove'), onPointerMove, {
        passive: true
    });

    if (!layoutManager.mobile) {
        startMouseInterval();

        dom.addEventListener(document, (window.PointerEvent ? 'pointermove' : 'mousemove'), onPointerMove, {
            passive: true
        });
    }

    /* eslint-disable-next-line compat/compat */
    dom.removeEventListener(document, (window.PointerEvent ? 'pointerenter' : 'mouseenter'), onPointerEnter, {
        capture: true,
        passive: true
    });

    dom.removeEventListener(document, 'cursorStateChange', onCursorStateChange, {
        passive: true
    });

    dom.removeEventListener(document, 'keydown', onKeyDown, {
        capture: true,
        passive: true
    });

    if (enableFocusWithMouse()) {
        dom.addEventListener(document, (window.PointerEvent ? 'pointerenter' : 'mouseenter'), onPointerEnter, {
            capture: true,
            passive: true
        });

        dom.addEventListener(document, 'cursorStateChange', onCursorStateChange, {
            passive: true
        });

        dom.addEventListener(document, 'keydown', onKeyDown, {
            capture: true,
            passive: true
        });
    }
}

function onAppSettingsChange(_e, name) {
    if (name === 'enablePointerFocus') {
        initMouse();
    }
}

initMouse();

Events.on(layoutManager, 'modechange', initMouse);
Events.on(appSettings, 'change', onAppSettingsChange);

export default {
    hideCursor,
    showCursor
};

