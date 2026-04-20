const WebSocket = require('ws');
const fs = require('fs');
const http = require('http');

const PORT = process.env.PORT || 8080;

let history = {};
try {
    const data = fs.readFileSync('history.json', 'utf8');
    history = JSON.parse(data);
} catch (err) {
    history = {};
}

const rooms = {
    'общая': new Set(),
    'игры': new Set()
};

// HTTP-сервер для отдачи статики
const server = http.createServer((req, res) => {
    if (req.url === '/') {
        const html = fs.readFileSync('index.html', 'utf8');
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(html);
    } else if (req.url === '/style.css') {
        const css = fs.readFileSync('style.css', 'utf8');
        res.writeHead(200, { 'Content-Type': 'text/css' });
        res.end(css);
    } else if (req.url === '/app.js') {
        const js = fs.readFileSync('app.js', 'utf8');
        res.writeHead(200, { 'Content-Type': 'application/javascript' });
        res.end(js);
    } else {
        res.writeHead(404);
        res.end('Not Found');
    }
});

// WebSocket-сервер
const wss = new WebSocket.Server({ server });

wss.on('connection', (ws) => {
    console.log('✅ Клиент подключился');
    
    ws.on('message', (rawMessage) => {
        let data;
        try {
            data = JSON.parse(rawMessage);
        } catch (err) {
            console.error('❌ Невалидный JSON:', rawMessage);
            return;
        }
        
        // === ВХОД ===
        if (data.type === 'join') {
            const { username, room } = data;
            
            if (!rooms[room]) {
                rooms[room] = new Set();
            }
            
            ws.username = username;
            ws.room = room;
            rooms[room].add(ws);
            
            console.log(`👤 ${username} вошёл в комнату "${room}"`);
            
            // Счётчик онлайн
            const count = rooms[room].size;
            rooms[room].forEach(client => {
                if (client.readyState === WebSocket.OPEN) {
                    client.send(JSON.stringify({ type: 'online', count }));
                }
            });
            
            // История комнаты
            if (history[room]) {
                history[room].forEach(msg => {
                    const [msgUsername, ...textParts] = msg.split(':');
                    const text = textParts.join(':').trim();
                    ws.send(JSON.stringify({
                        type: 'message',
                        username: msgUsername,
                        text: text,
                        full: msg
                    }));
                });
            }
            
            // Оповещение о входе
            rooms[room].forEach(client => {
                if (client.readyState === WebSocket.OPEN) {
                    client.send(JSON.stringify({
                        type: 'system',
                        text: `📢 ${username} присоединился к комнате`
                    }));
                }
            });
            
            // Приветствие
            ws.send(JSON.stringify({
                type: 'system',
                text: `✅ Вы вошли в комнату "${room}" как ${username}`
            }));
            return;
        }
        
        // === СООБЩЕНИЕ ===
        if (data.type === 'message') {
            if (!ws.username || !ws.room) {
                ws.send(JSON.stringify({ type: 'error', text: 'Сначала войдите в комнату' }));
                return;
            }
            
            const fullMessage = `${ws.username}: ${data.text}`;
            console.log(`📩 [${ws.room}] ${fullMessage}`);
            
            rooms[ws.room].forEach(client => {
                if (client.readyState === WebSocket.OPEN) {
                    client.send(JSON.stringify({
                        type: 'message',
                        username: ws.username,
                        text: data.text,
                        full: fullMessage
                    }));
                }
            });
            
            if (!history[ws.room]) history[ws.room] = [];
            history[ws.room].push(fullMessage);
            if (history[ws.room].length > 50) {
                history[ws.room] = history[ws.room].slice(-50);
            }
            
            fs.writeFile('history.json', JSON.stringify(history), (err) => {
                if (err) console.error('Ошибка записи:', err);
            });
            return;
        }
        
        ws.send(JSON.stringify({ type: 'error', text: 'Неизвестный тип сообщения' }));
    });
    
    // === ОТКЛЮЧЕНИЕ ===
    ws.on('close', () => {
        if (ws.username && ws.room && rooms[ws.room]) {
            const room = ws.room;
            rooms[room].delete(ws);
            console.log(`❌ ${ws.username} покинул комнату "${room}"`);
            
            const count = rooms[room].size;
            rooms[room].forEach(client => {
                if (client.readyState === WebSocket.OPEN) {
                    client.send(JSON.stringify({ type: 'online', count }));
                }
            });
            
            rooms[room].forEach(client => {
                if (client.readyState === WebSocket.OPEN) {
                    client.send(JSON.stringify({
                        type: 'system',
                        text: `📢 ${ws.username} покинул комнату`
                    }));
                }
            });
            
            if (rooms[room].size === 0) {
                delete rooms[room];
                console.log(`🗑️ Комната "${room}" удалена (пуста)`);
            }
        }
    });
});

server.listen(PORT, () => {
    console.log(`🚀 Сервер запущен на порту ${PORT}`);
});