'use strict';

/* =========================================
   GATHA AI — CHAT CONTROLLER
   Endpoint and payload format are unchanged:
   POST { messages: [{ role, content }] } -> { result }
========================================== */

const API_URL = 'https://chatbot-api-gatha.akunalt2727.workers.dev';
const BOT_AVATAR_URL = 'gatha_ai_bot_icon.png';

const MAX_HISTORY_MESSAGES = 12; // 6 exchanges of conversation context
const REQUEST_TIMEOUT_MS = 60000;
const MAX_INPUT_HEIGHT_PX = 132;

const chatLog = document.getElementById('chat-log');
const mainContent = document.getElementById('main-content');
const welcome = document.getElementById('welcome');
const composerForm = document.getElementById('composer-form');
const userInput = document.getElementById('user-input');
const sendButton = document.getElementById('send-button');
const statusElement = document.getElementById('connection-status');
const statusLabel = document.getElementById('status-label');

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

/** Conversation sent to the API, trimmed to the most recent turns. */
const conversation = [];

let isLoading = false;

class ChatError extends Error {
    constructor(message, kind, status = 0) {
        super(message);
        this.name = 'ChatError';
        this.kind = kind;
        this.status = status;
    }
}

/* ---------- VIEWPORT (virtual keyboard & mobile browser chrome) ---------- */

function syncViewportHeight() {
    const viewport = window.visualViewport;
    // While pinch-zoomed, keep the full layout height so panning still works.
    const isZoomed = viewport && Math.abs(viewport.scale - 1) > 0.01;
    const height = viewport && !isZoomed ? viewport.height : window.innerHeight;

    document.documentElement.style.setProperty('--app-height', `${Math.round(height)}px`);
}

/* ---------- CONNECTION STATUS ---------- */

function setConnection(online) {
    statusElement.dataset.state = online ? 'online' : 'offline';
    statusLabel.textContent = online ? 'Online' : 'Offline';
}

/* ---------- INPUT ---------- */

function resizeInput() {
    userInput.style.height = 'auto';
    userInput.style.height = `${Math.min(userInput.scrollHeight, MAX_INPUT_HEIGHT_PX)}px`;
    userInput.style.overflowY = userInput.scrollHeight > MAX_INPUT_HEIGHT_PX ? 'auto' : 'hidden';
}

function clearInput() {
    userInput.value = '';
    resizeInput();
    updateSendButton();
}

function updateSendButton() {
    sendButton.disabled = isLoading || userInput.value.trim() === '';
}

function setLoading(loading) {
    isLoading = loading;
    sendButton.classList.toggle('is-loading', loading);
    sendButton.setAttribute('aria-label', loading ? 'Sending message' : 'Send message');
    updateSendButton();
}

/* ---------- SCROLL ---------- */

function scrollToBottom() {
    window.requestAnimationFrame(() => {
        mainContent.scrollTo({
            top: mainContent.scrollHeight,
            behavior: reduceMotion.matches ? 'auto' : 'smooth'
        });
    });
}

/* ---------- MESSAGE RENDERING ---------- */

function hideWelcome() {
    if (welcome && !welcome.hidden) {
        welcome.hidden = true;
    }
}

function createBotAvatar() {
    const avatar = document.createElement('img');
    avatar.className = 'bot-avatar';
    avatar.src = BOT_AVATAR_URL;
    avatar.alt = '';
    avatar.width = 28;
    avatar.height = 28;
    avatar.setAttribute('aria-hidden', 'true');
    return avatar;
}

function createBotRow(bubble) {
    const row = document.createElement('div');
    row.className = 'message message--bot';
    row.appendChild(createBotAvatar());
    row.appendChild(bubble);
    return row;
}

function appendMessage(sender, text, variant) {
    hideWelcome();

    const row = document.createElement('div');
    row.className = `message message--${sender}`;

    const bubble = document.createElement('div');
    bubble.className = 'bubble';
    bubble.textContent = text;

    if (sender === 'bot') {
        if (variant === 'error') {
            bubble.classList.add('bubble--error');
        }
        row.appendChild(createBotAvatar());
    }

    row.appendChild(bubble);
    chatLog.appendChild(row);
    scrollToBottom();
    return row;
}

function appendTyping() {
    hideWelcome();

    const bubble = document.createElement('div');
    bubble.className = 'bubble bubble--typing';
    bubble.setAttribute('aria-hidden', 'true');

    for (let index = 0; index < 3; index += 1) {
        bubble.appendChild(document.createElement('span'));
    }

    const row = createBotRow(bubble);
    row.setAttribute('role', 'status');
    row.setAttribute('aria-label', 'Gatha is typing');

    chatLog.appendChild(row);
    scrollToBottom();
    return row;
}

/* ---------- HISTORY ---------- */

function pushHistory(message) {
    conversation.push(message);

    while (conversation.length > MAX_HISTORY_MESSAGES) {
        conversation.shift();
    }

    // Some chat models expect the context to begin with a user turn.
    while (conversation.length > 0 && conversation[0].role !== 'user') {
        conversation.shift();
    }
}

/* ---------- API ---------- */

async function requestReply() {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        let response;

        try {
            response = await fetch(API_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ messages: conversation }),
                signal: controller.signal
            });
        } catch (error) {
            if (error.name === 'AbortError') {
                throw new ChatError('Request timed out', 'timeout');
            }
            throw new ChatError(error.message || 'Network request failed', 'network');
        }

        let rawResponse;

        try {
            rawResponse = await response.text();
        } catch (error) {
            if (error.name === 'AbortError') {
                throw new ChatError('Request timed out', 'timeout');
            }
            throw new ChatError(error.message || 'Failed to read response', 'network');
        }

        let result = null;

        try {
            result = JSON.parse(rawResponse);
        } catch {
            result = null;
        }

        if (!response.ok) {
            const detail = result && typeof result.error === 'string'
                ? result.error
                : `HTTP ${response.status}`;
            throw new ChatError(detail, 'http', response.status);
        }

        if (!result || typeof result.result !== 'string' || result.result.trim() === '') {
            throw new ChatError('Unexpected or empty reply from API', 'invalid');
        }

        return result.result.trim();
    } finally {
        window.clearTimeout(timeoutId);
    }
}

function describeError(error) {
    switch (error && error.kind) {
        case 'timeout':
            return 'Gatha is taking longer than usual to answer. Please try again.';
        case 'network':
            return 'Gatha can\'t be reached right now. Check your connection and try again.';
        case 'http':
            if (error.status === 429) {
                return 'Gatha is receiving too many messages right now. Wait a moment and try again.';
            }
            return `Gatha couldn't answer that request (error ${error.status}). Please try again.`;
        default:
            return 'Gatha sent back an answer that could not be read. Please try again.';
    }
}

/* ---------- SEND FLOW ---------- */

async function sendMessage() {
    const message = userInput.value.trim();

    if (!message || isLoading) {
        return;
    }

    appendMessage('user', message);
    pushHistory({ role: 'user', content: message });

    setLoading(true);
    clearInput();

    const typingIndicator = appendTyping();

    try {
        const reply = await requestReply();

        typingIndicator.remove();
        pushHistory({ role: 'assistant', content: reply });
        appendMessage('bot', reply);
        setConnection(true);
    } catch (error) {
        typingIndicator.remove();

        // Drop the failed user turn so the next attempt starts clean.
        conversation.pop();

        console.error('Chatbot error:', error);
        appendMessage('bot', describeError(error), 'error');

        if (error && error.kind === 'network') {
            setConnection(false);
        }
    } finally {
        setLoading(false);

        if (finePointer.matches) {
            userInput.focus();
        }
    }
}

/* ---------- EVENTS ---------- */

composerForm.addEventListener('submit', (event) => {
    event.preventDefault();
    sendMessage();
});

userInput.addEventListener('input', () => {
    resizeInput();
    updateSendButton();
});

userInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        sendMessage();
    }
});

window.addEventListener('online', () => setConnection(true));
window.addEventListener('offline', () => setConnection(false));

window.addEventListener('resize', syncViewportHeight);

if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncViewportHeight);
}

/* ---------- INIT ---------- */

syncViewportHeight();
resizeInput();
updateSendButton();

if (!navigator.onLine) {
    setConnection(false);
}
