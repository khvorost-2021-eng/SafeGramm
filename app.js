// DOM-элементы
const loginScreen = document.getElementById('loginScreen');
const chatScreen = document.getElementById('chatScreen');
const usernameInput = document.getElementById('usernameInput');
const roomInput = document.getElementById('roomInput');
const joinBtn = document.getElementById('joinBtn');
const usernameDisplay = document.getElementById('usernameDisplay');
const roomDisplay = document.getElementById('roomDisplay');
const messages = document.getElementById('messages');
const messageInput = document.getElementById('messageInput');
const sendBtn = document.getElementById('sendBtn');
const onlineCount = document.getElementById('onlineCount');
const logoutBtn = document.getElementById('logoutBtn');

let ws = null;
let username = '';
let currentRoom = '';

// Определяем URL для WebSocket
const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
const wsUrl = isLocal ? 'ws://localhost:8080' : `wss://${location.host}`;

// Функция подключения
function connectToChat(name, room) {
    username = name;
    currentRoom = room;
    
    ws = new WebSocket(wsUrl);
    
    ws.onopen = () => {
        ws.send(JSON.stringify({
            type: 'join',
            username: username,
            room: currentRoom
        }));
        
        localStorage.setItem('username', username);
        localStorage.setItem('room', currentRoom);
        
        usernameDisplay.textContent = username;
        roomDisplay.textContent = currentRoom;
        loginScreen.style.display = 'none';
        chatScreen.style.display = 'block';
        messageInput.disabled = false;
        sendBtn.disabled = false;
    };
    
    ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        
        if (data.type === 'online') {
            onlineCount.textContent = data.count;
            return;
        }
        
        const emptyMsg = messages.querySelector('.empty-message');
        if (emptyMsg) emptyMsg.remove();
        
        const msgDiv = document.createElement('div');
        msgDiv.className = 'message';
        
        if (data.type === 'system') {
            msgDiv.classList.add('system');
            msgDiv.innerHTML = `<div class="message-bubble system-bubble">${data.text}</div>`;
        } else if (data.type === 'message') {
            if (data.username === username) {
                msgDiv.classList.add('own');
            }
            msgDiv.innerHTML = `
                <div class="message-username">${data.username}</div>
                <div class="message-bubble">${data.text}</div>
            `;
        } else if (data.type === 'error') {
            msgDiv.classList.add('error');
            msgDiv.innerHTML = `<div class="message-bubble error-bubble">⚠️ ${data.text}</div>`;
        }
        
        messages.appendChild(msgDiv);
        messages.scrollTop = messages.scrollHeight;
    };
    
    ws.onclose = () => {
        const msgDiv = document.createElement('div');
        msgDiv.className = 'message system';
        msgDiv.innerHTML = '<div class="message-bubble system-bubble">🔌 Соединение потеряно</div>';
        messages.appendChild(msgDiv);
        onlineCount.textContent = '0';
    };
}

// Ручной вход
joinBtn.addEventListener('click', () => {
    const name = usernameInput.value.trim();
    const room = roomInput.value.trim();
    
    if (!name || !room) {
        alert('Введите имя и комнату');
        return;
    }
    
    connectToChat(name, room);
});

// Авто-вход
const savedUsername = localStorage.getItem('username');
const savedRoom = localStorage.getItem('room');

if (savedUsername && savedRoom) {
    usernameInput.value = savedUsername;
    roomInput.value = savedRoom;
    connectToChat(savedUsername, savedRoom);
}

// Отправка сообщений
sendBtn.addEventListener('click', () => {
    const text = messageInput.value.trim();
    if (text && ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'message', text }));
        messageInput.value = '';
    }
});

messageInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') sendBtn.click();
});

// Выход
logoutBtn.addEventListener('click', () => {
    localStorage.removeItem('username');
    localStorage.removeItem('room');
    location.reload();
});