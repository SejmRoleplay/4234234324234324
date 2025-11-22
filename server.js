// --- Importy i Inicjalizacja ---
const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
// Socket.IO jest kluczowy dla komunikacji real-time
const io = new Server(server);
const PORT = 3000;

// Serwowanie plików statycznych z katalogu 'public'
app.use(express.static(path.join(__dirname, 'public')));

// --- Dane Systemowe ---
// Loginy i hasła posłów
const USERS = [
    // login | haslo | nazwisko | imie
    { login: 'pp', password: '123', name: 'Paweł Antoni Peza' },
    { login: 'ak', password: '456', name: 'Anna Kowalska' },
    { login: 'tm', password: '789', name: 'Tadeusz Marek' },
    // Dodaj więcej posłów tutaj!
];

// Logowanie Administratora
const ADMIN_LOGIN = { login: 'admin', password: '123' };

// --- Globalny Stan Głosowania ---
let votingState = {
    number: 0,
    isOpen: false, // czy głosowanie jest aktualnie otwarte
    votes: {
        za: 0,
        przeciw: 0,
        wstrzymaloSie: 0,
    },
    // Przechowuje loginy posłów, którzy oddali głos w bieżącym głosowaniu
    votedUsers: [], 
};

// --- Logika Gniazd (Sockets) ---

io.on('connection', (socket) => {
    console.log(`Użytkownik podłączony: ${socket.id}`);
    
    // 1. Wysyłanie aktualnego stanu do nowo podłączonych klientów
    socket.emit('current-state', votingState);

    // 2. Logowanie posła
    socket.on('user-login', (credentials, callback) => {
        const user = USERS.find(u => 
            u.login === credentials.login && u.password === credentials.password
        );
        if (user) {
            // Po udanym logowaniu zwracamy dane użytkownika
            callback({ success: true, user: user });
        } else {
            callback({ success: false, message: 'Nieprawidłowy login lub hasło.' });
        }
    });

    // 3. Logowanie Administratora
    socket.on('admin-login', (credentials, callback) => {
        if (credentials.login === ADMIN_LOGIN.login && credentials.password === ADMIN_LOGIN.password) {
            callback({ success: true });
        } else {
            callback({ success: false, message: 'Nieprawidłowe dane administratora.' });
        }
    });

    // 4. Otwarcie Głosowania (tylko Admin)
    socket.on('otworz-glosowanie', () => {
        if (votingState.isOpen) return; // Zapobieganie podwójnemu otwarciu

        votingState.number++;
        votingState.isOpen = true;
        votingState.votes = { za: 0, przeciw: 0, wstrzymaloSie: 0 };
        votingState.votedUsers = [];
        
        console.log(`Głosowanie nr ${votingState.number} zostało OTWARTE.`);

        // Wysyłanie sygnału do wszystkich klientów (Maszynek i Tablicy)
        io.emit('glosowanie-otwarte', votingState);
    });

    // 5. Przyjmowanie Głosu (tylko z Maszynki)
    socket.on('oddaj-glos', (data, callback) => {
        if (!votingState.isOpen) {
            return callback({ success: false, message: 'Głosowanie jest zamknięte.' });
        }
        if (votingState.votedUsers.includes(data.login)) {
            return callback({ success: false, message: 'Już głosowałeś w tej turze.' });
        }

        // Rejestracja głosu
        const voteKey = data.vote;
        if (votingState.votes.hasOwnProperty(voteKey)) {
             votingState.votes[voteKey]++;
             votingState.votedUsers.push(data.login);
        } else {
             return callback({ success: false, message: 'Nieznany typ głosu.' });
        }
       
        console.log(`Głos zarejestrowany: ${data.login} -> ${data.vote}`);

        // Potwierdzenie oddania głosu dla Maszynki
        callback({ success: true });
        
        // Aktualizacja wyników na Tablicy Wyników (live)
        io.emit('aktualizacja-wynikow-live', votingState);
    });
    
    // 6. Zamknięcie Głosowania (tylko Admin)
    socket.on('zamknij-glosowanie', () => {
        if (!votingState.isOpen) return;
        
        votingState.isOpen = false;
        
        console.log(`Głosowanie nr ${votingState.number} zostało ZAMKNIĘTE. Liczba głosujących: ${votingState.votedUsers.length}`);

        // Wysyłanie sygnału do wszystkich klientów
        io.emit('glosowanie-zamkniete', votingState);
    });

    socket.on('disconnect', () => {
        console.log(`Użytkownik rozłączony: ${socket.id}`);
    });
});

// --- Uruchomienie Serwera ---

server.listen(PORT, '0.0.0.0', () => {
    // 0.0.0.0 sprawia, że serwer jest dostępny w sieci domowej
    console.log(`\n--- System Głosowania Sejm ---`);
    console.log(`Serwer działa na http://Twoj_IP_Domowy:${PORT}`);
    console.log(`Pamiętaj, aby na każdym urządzeniu użyć adresu IP tego komputera.`);
});