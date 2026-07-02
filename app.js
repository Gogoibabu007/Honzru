/* -------------------------------------------------------------
 * NEXUSCALL - CORE APPLICATION SCRIPT (AUTH, WEBRTC & UI LOGIC)
 * ------------------------------------------------------------- */

// Global state variables
let currentUser = null;
let googleClientId = '';
let peer = null;
let currentCall = null;
let currentChatConn = null;
let localStream = null;
let screenStream = null;
let isMuted = false;
let isCameraOff = false;
let isScreenSharing = false;
let callTimerInterval = null;
let callStartTime = 0;
let activeView = 'login-screen';

// --- 1. PARTICLE CANVAS ANIMATION (Premium Visual Polish) ---
const canvas = document.getElementById('particle-canvas');
const ctx = canvas.getContext('2d');
let particles = [];
let mouse = { x: null, y: null, radius: 150 };

function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

window.addEventListener('mousemove', (e) => {
    mouse.x = e.x;
    mouse.y = e.y;
});
window.addEventListener('mouseleave', () => {
    mouse.x = null;
    mouse.y = null;
});

class Particle {
    constructor() {
        this.x = Math.random() * canvas.width;
        this.y = Math.random() * canvas.height;
        this.size = Math.random() * 2 + 1;
        this.speedX = Math.random() * 0.6 - 0.3;
        this.speedY = Math.random() * 0.6 - 0.3;
        this.color = Math.random() > 0.5 ? 'rgba(99, 102, 241, 0.25)' : 'rgba(6, 182, 212, 0.25)';
    }
    update() {
        this.x += this.speedX;
        this.y += this.speedY;

        // Bounce on boundaries
        if (this.x < 0 || this.x > canvas.width) this.speedX *= -1;
        if (this.y < 0 || this.y > canvas.height) this.speedY *= -1;

        // Mouse interaction
        if (mouse.x != null && mouse.y != null) {
            let dx = mouse.x - this.x;
            let dy = mouse.y - this.y;
            let distance = Math.sqrt(dx * dx + dy * dy);
            if (distance < mouse.radius) {
                let force = (mouse.radius - distance) / mouse.radius;
                let dirX = dx / distance;
                let dirY = dy / distance;
                this.x -= dirX * force * 2;
                this.y -= dirY * force * 2;
            }
        }
    }
    draw() {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

function initParticles() {
    particles = [];
    const count = Math.floor((canvas.width * canvas.height) / 12000);
    for (let i = 0; i < Math.min(count, 100); i++) {
        particles.push(new Particle());
    }
}
initParticles();
window.addEventListener('resize', initParticles);

function animateParticles() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Draw connections (networking aesthetic)
    for (let i = 0; i < particles.length; i++) {
        particles[i].update();
        particles[i].draw();
        
        for (let j = i + 1; j < particles.length; j++) {
            let dx = particles[i].x - particles[j].x;
            let dy = particles[i].y - particles[j].y;
            let dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 120) {
                let opacity = (120 - dist) / 120 * 0.15;
                ctx.strokeStyle = `rgba(99, 102, 241, ${opacity})`;
                ctx.lineWidth = 0.8;
                ctx.beginPath();
                ctx.moveTo(particles[i].x, particles[i].y);
                ctx.lineTo(particles[j].x, particles[j].y);
                ctx.stroke();
            }
        }
    }
    requestAnimationFrame(animateParticles);
}
animateParticles();


// --- 2. AUTHENTICATION & INITIALIZATION ---

document.addEventListener('DOMContentLoaded', () => {
    // Check local storage for pre-configured Google Client ID
    const savedClientId = localStorage.getItem('google_client_id');
    if (savedClientId) {
        googleClientId = savedClientId;
        document.getElementById('google-client-id').value = savedClientId;
        initGoogleSignIn();
    }
    
    // Check if user session already exists in sessionStorage
    const savedUser = sessionStorage.getItem('nexuscall_user');
    if (savedUser) {
        currentUser = JSON.parse(savedUser);
        enterDashboard();
    }
});

// Switch login view tabs (Google Auth vs Developer Bypass)
function switchLoginTab(tab) {
    const tabs = document.querySelectorAll('.tab-btn');
    const contents = document.querySelectorAll('.tab-content');
    
    tabs.forEach(t => t.classList.remove('active'));
    contents.forEach(c => c.classList.remove('active'));
    
    if (tab === 'google') {
        document.getElementById('btn-tab-google').classList.add('active');
        document.getElementById('auth-google-content').classList.add('active');
    } else {
        document.getElementById('btn-tab-dev').classList.add('active');
        document.getElementById('auth-dev-content').classList.add('active');
    }
}

// Save Google Client ID & Init Sign In
function saveClientId() {
    const idInput = document.getElementById('google-client-id').value.trim();
    if (!idInput) {
        showToast('Please enter a valid Google Client ID', 'error');
        return;
    }
    googleClientId = idInput;
    localStorage.setItem('google_client_id', idInput);
    showToast('Client ID applied successfully!', 'success');
    initGoogleSignIn();
}

// Initialize Google Sign-In (GIS) button
function initGoogleSignIn() {
    if (!googleClientId) return;
    
    try {
        if (typeof google === 'undefined' || !google.accounts || !google.accounts.id) {
            console.warn('Google Identity Services SDK is not loaded yet. Retrying...');
            setTimeout(initGoogleSignIn, 1000);
            return;
        }
        
        google.accounts.id.initialize({
            client_id: googleClientId,
            callback: handleGoogleAuthResponse
        });
        
        google.accounts.id.renderButton(
            document.getElementById('google-signin-btn'),
            { theme: 'dark', size: 'large', width: '280px', shape: 'pill' }
        );
    } catch (err) {
        console.error('Google Sign-In initialization failed:', err);
        document.getElementById('google-auth-error').innerText = 'Could not load Google Sign-In. Check console.';
    }
}

// Decode GIS JWT token to extract profile data
function handleGoogleAuthResponse(response) {
    try {
        const idToken = response.credential;
        // JWT is Header.Payload.Signature; we decode the middle part (Payload)
        const base64Url = idToken.split('.')[1];
        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
        const jsonPayload = decodeURIComponent(window.atob(base64).split('').map(c => {
            return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
        }).join(''));
        
        const payload = JSON.parse(jsonPayload);
        
        currentUser = {
            name: payload.name,
            email: payload.email,
            picture: payload.picture,
            type: 'google'
        };
        
        sessionStorage.setItem('nexuscall_user', JSON.stringify(currentUser));
        showToast(`Welcome back, ${currentUser.name}!`, 'success');
        enterDashboard();
    } catch (err) {
        console.error('Failed to parse Google credentials:', err);
        showToast('Google Sign-In decoding failed.', 'error');
    }
}

// Handle Developer Mode Bypass Login
function handleDevLogin(event) {
    event.preventDefault();
    const email = document.getElementById('dev-email').value.trim();
    const name = document.getElementById('dev-name').value.trim();
    
    if (!email || !name) {
        showToast('Please fill out all dev login fields', 'error');
        return;
    }
    
    currentUser = {
        name: name,
        email: email,
        // Draw a premium default UI avatar from letter or robohash
        picture: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(email)}`,
        type: 'developer'
    };
    
    sessionStorage.setItem('nexuscall_user', JSON.stringify(currentUser));
    showToast(`Logged in as Developer: ${name}`, 'success');
    enterDashboard();
}

// Switch views with slide/scale animations
function switchView(viewId) {
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById(viewId).classList.add('active');
    activeView = viewId;
}

// Enter Dashboard Screen
function enterDashboard() {
    switchView('dashboard-screen');
    
    // Update Header profile widgets
    document.getElementById('user-avatar').src = currentUser.picture;
    document.getElementById('user-display-name').innerText = currentUser.name;
    document.getElementById('user-email-text').innerText = currentUser.email;
    document.getElementById('my-peer-email').innerText = currentUser.email;
    
    // Start local camera preview in dashboard
    initLocalMediaPreview();
    
    // Initialize WebRTC Signaling connection
    initPeerConnection();
}

// Logout session
function handleLogout() {
    // Stop camera stream preview
    stopLocalMedia();
    
    // Terminate active Peer connection
    if (peer) {
        peer.destroy();
        peer = null;
    }
    
    currentUser = null;
    sessionStorage.removeItem('nexuscall_user');
    
    // Clear display inputs
    document.getElementById('my-peer-email').innerText = 'loading...';
    document.getElementById('peer-status-text').innerText = 'Disconnected';
    document.getElementById('peer-status-dot').className = 'status-dot red';
    
    switchView('login-screen');
    showToast('Logged out successfully', 'info');
    
    // Re-initialize GIS in case Client ID is already configured
    setTimeout(initGoogleSignIn, 500);
}


// --- 3. MEDIA TRACKS & CAMERA PREVIEW MANAGEMENT ---

async function initLocalMediaPreview() {
    try {
        if (localStream) {
            // Already initialized
            const previewVideo = document.getElementById('local-preview');
            previewVideo.srcObject = localStream;
            return;
        }
        
        localStream = await navigator.mediaDevices.getUserMedia({
            video: {
                width: { ideal: 1280 },
                height: { ideal: 720 },
                facingMode: "user"
            },
            audio: true
        });
        
        const previewVideo = document.getElementById('local-preview');
        if (previewVideo) {
            previewVideo.srcObject = localStream;
        }
    } catch (err) {
        console.error('Error obtaining media devices:', err);
        showToast('Permissions denied for Camera/Microphone. Calling requires media access.', 'error');
    }
}

function stopLocalMedia() {
    if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
        localStream = null;
    }
    if (screenStream) {
        screenStream.getTracks().forEach(track => track.stop());
        screenStream = null;
    }
    
    const previewVideo = document.getElementById('local-preview');
    if (previewVideo) previewVideo.srcObject = null;
}


// --- 4. PEERJS SIGNALLING (WEBRTC EXCHANGE) ---

function initPeerConnection() {
    if (peer) return;
    
    // Sanitize email address to construct a valid Peer ID (only letters, numbers, rails, underscores)
    const sanitizedId = currentUser.email.toLowerCase().replace(/[^a-z0-9]/g, '_');
    
    document.getElementById('peer-status-text').innerText = 'Registering on network...';
    document.getElementById('peer-status-dot').className = 'status-dot orange pulse';
    
    // Create new PeerJS instance. Uses PeerJS cloud server.
    peer = new Peer(sanitizedId, {
        debug: 1, // Only print warnings and errors
        config: {
            iceServers: [
                { urls: 'stun:stun.l.google.com:19302' },
                { urls: 'stun:stun1.l.google.com:19302' },
                { urls: 'stun:stun2.l.google.com:19302' }
            ]
        }
    });
    
    // Peer successfully connected to cloud signaling server
    peer.on('open', (id) => {
        console.log('Peer registered with ID:', id);
        document.getElementById('peer-status-text').innerText = 'Online - Ready for calls';
        document.getElementById('peer-status-dot').className = 'status-dot green pulse';
    });
    
    // Handle incoming data connections (for text chat)
    peer.on('connection', (conn) => {
        setupChatConnection(conn);
    });
    
    // Handle incoming media calls
    peer.on('call', (incomingCall) => {
        // Play ringtone or show incoming call modal
        handleIncomingCallPrompt(incomingCall);
    });
    
    // Connection error handler
    peer.on('error', (err) => {
        console.error('PeerJS Connection Error:', err);
        
        if (err.type === 'unavailable-id') {
            showToast('Account is already logged in on another tab or browser.', 'error');
            handleLogout();
        } else if (err.type === 'peer-not-found') {
            showToast('Target user is not registered or is currently offline.', 'error');
            resetOutgoingCallUI();
        } else {
            showToast(`Signaling error: ${err.message || err.type}`, 'error');
            document.getElementById('peer-status-text').innerText = 'Signaling offline. Reconnecting...';
            document.getElementById('peer-status-dot').className = 'status-dot red';
        }
    });
    
    peer.on('disconnected', () => {
        console.log('Peer disconnected from signaling server. Reconnecting...');
        document.getElementById('peer-status-text').innerText = 'Reconnecting to network...';
        document.getElementById('peer-status-dot').className = 'status-dot orange pulse';
        peer.reconnect();
    });
}


// --- 5. OUTGOING & INCOMING CALL MANAGEMENT ---

// Initiating a call
async function startOutgoingCall(event) {
    event.preventDefault();
    
    const targetEmail = document.getElementById('peer-email-input').value.trim();
    if (!targetEmail) {
        showToast('Please specify a target email address', 'error');
        return;
    }
    
    if (targetEmail.toLowerCase() === currentUser.email.toLowerCase()) {
        showToast('You cannot call your own email address.', 'error');
        return;
    }
    
    const sanitizedTargetId = targetEmail.toLowerCase().replace(/[^a-z0-9]/g, '_');
    
    // Double check we have local camera tracks
    if (!localStream) {
        showToast('Re-requesting camera and microphone access...', 'info');
        await initLocalMediaPreview();
        if (!localStream) return;
    }
    
    showToast(`Calling ${targetEmail}...`, 'info');
    
    // Initialize WebRTC media call
    const call = peer.call(sanitizedTargetId, localStream, {
        metadata: {
            callerName: currentUser.name,
            callerEmail: currentUser.email,
            callerPicture: currentUser.picture
        }
    });
    
    // Set up call events
    setupMediaCallEvents(call);
    
    // Also establish the data channel for chat
    const conn = peer.connect(sanitizedTargetId, {
        metadata: {
            callerName: currentUser.name,
            callerEmail: currentUser.email,
            callerPicture: currentUser.picture
        }
    });
    setupChatConnection(conn);
    
    // Transition to video call screen layout
    document.getElementById('call-peer-name').innerText = targetEmail;
    document.getElementById('local-video').srcObject = localStream;
    switchView('call-screen');
}

function resetOutgoingCallUI() {
    if (activeView === 'call-screen') {
        switchView('dashboard-screen');
        // Resume local stream on dashboard preview
        initLocalMediaPreview();
    }
}

// Incoming Call Prompts
let tempIncomingCall = null;
function handleIncomingCallPrompt(call) {
    tempIncomingCall = call;
    
    // Read caller info from metadata
    const callerData = call.metadata || {};
    const name = callerData.callerName || 'Anonymous User';
    const email = callerData.callerEmail || 'unknown@email.com';
    const avatar = callerData.callerPicture || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(email)}`;
    
    document.getElementById('caller-name').innerText = name;
    document.getElementById('caller-email').innerText = email;
    document.getElementById('caller-avatar').src = avatar;
    
    // Open modal backdrop
    document.getElementById('incoming-call-modal').classList.add('active');
    
    // Play ring sound (Browser standard beep)
    playIncomingRingBeep();
}

function acceptIncomingCall() {
    if (!tempIncomingCall) return;
    
    document.getElementById('incoming-call-modal').classList.remove('active');
    showToast('Answering incoming call...', 'success');
    
    // Answering call with local video stream
    tempIncomingCall.answer(localStream);
    
    // Transition views
    const callerEmail = tempIncomingCall.metadata?.callerEmail || 'Peer';
    document.getElementById('call-peer-name').innerText = callerEmail;
    document.getElementById('local-video').srcObject = localStream;
    
    setupMediaCallEvents(tempIncomingCall);
    
    switchView('call-screen');
    tempIncomingCall = null;
}

function declineIncomingCall() {
    if (tempIncomingCall) {
        tempIncomingCall.close();
        tempIncomingCall = null;
    }
    document.getElementById('incoming-call-modal').classList.remove('active');
    showToast('Call declined.', 'info');
}

// Manage Media Call Stream Events
function setupMediaCallEvents(call) {
    currentCall = call;
    
    // Remote peer answers and sends their stream
    call.on('stream', (remoteStream) => {
        console.log('Received remote media stream');
        const remoteVideo = document.getElementById('remote-video');
        remoteVideo.srcObject = remoteStream;
        
        // Hide avatar overlay when video stream starts
        document.getElementById('remote-video-disabled-overlay').classList.remove('active');
        
        // Start duration timer if not running
        startCallTimer();
    });
    
    call.on('close', () => {
        handleCallClosed();
    });
    
    call.on('error', (err) => {
        console.error('Call stream error:', err);
        handleCallClosed();
    });
}

function handleCallClosed() {
    showToast('Call ended.', 'info');
    stopCallTimer();
    
    // Reset video elements
    document.getElementById('remote-video').srcObject = null;
    document.getElementById('local-video').srcObject = null;
    
    // Reset call status toggle keys
    isMuted = false;
    isCameraOff = false;
    isScreenSharing = false;
    updateMediaControlButtons();
    
    // Close data chat session
    if (currentChatConn) {
        currentChatConn.close();
        currentChatConn = null;
    }
    
    // Stop sharing screen if active
    if (screenStream) {
        screenStream.getTracks().forEach(t => t.stop());
        screenStream = null;
    }
    
    // Hide chat sidebar
    document.getElementById('call-chat-sidebar').classList.remove('active');
    document.getElementById('chat-unread-badge').classList.remove('active');
    document.getElementById('chat-unread-badge').innerText = '';
    
    // Close modal if open
    document.getElementById('incoming-call-modal').classList.remove('active');
    
    // Return to dashboard
    enterDashboard();
}

function hangUpCall() {
    if (currentCall) {
        currentCall.close();
        currentCall = null;
    }
    handleCallClosed();
}


// --- 6. TEXT CHAT CONTEXT & WEB DATA CONNECTION ---

function setupChatConnection(conn) {
    currentChatConn = conn;
    
    conn.on('open', () => {
        console.log('Data connection active for chat');
        
        // Clear message logs
        document.getElementById('chat-messages-container').innerHTML = '';
    });
    
    conn.on('data', (data) => {
        if (data.type === 'chat') {
            appendChatMessage(data.sender, data.text, 'incoming');
            
            // Show unread notification badge if chat panel is closed
            const chatPanel = document.getElementById('call-chat-sidebar');
            if (!chatPanel.classList.contains('active')) {
                const badge = document.getElementById('chat-unread-badge');
                badge.classList.add('active');
                const count = parseInt(badge.innerText || '0') + 1;
                badge.innerText = count;
            }
        }
    });
    
    conn.on('close', () => {
        currentChatConn = null;
        console.log('Chat data connection closed');
    });
}

function sendChatMessage(event) {
    event.preventDefault();
    const input = document.getElementById('chat-input-field');
    const msgText = input.value.trim();
    
    if (!msgText) return;
    
    // Append to UI immediately
    appendChatMessage(currentUser.name, msgText, 'outgoing');
    
    // Dispatch via Peer data connection
    if (currentChatConn && currentChatConn.open) {
        currentChatConn.send({
            type: 'chat',
            sender: currentUser.name,
            text: msgText
        });
    } else {
        showToast('Message not sent. Chat channel is not connected.', 'error');
    }
    
    input.value = '';
    input.focus();
}

function appendChatMessage(sender, text, direction) {
    const container = document.getElementById('chat-messages-container');
    const msgElement = document.createElement('div');
    msgElement.className = `message ${direction}`;
    msgElement.innerText = text;
    
    container.appendChild(msgElement);
    container.scrollTop = container.scrollHeight;
}

function toggleChatPanel() {
    const sidebar = document.getElementById('call-chat-sidebar');
    const badge = document.getElementById('chat-unread-badge');
    
    sidebar.classList.toggle('active');
    
    if (sidebar.classList.contains('active')) {
        // Clear unread counts
        badge.classList.remove('active');
        badge.innerText = '';
        setTimeout(() => document.getElementById('chat-input-field').focus(), 300);
    }
}


// --- 7. AUDIO/VIDEO CONTROL SWITCHES ---

// Toggle Mic
function toggleMic() {
    if (!localStream) return;
    
    isMuted = !isMuted;
    localStream.getAudioTracks().forEach(track => {
        track.enabled = !isMuted;
    });
    
    updateMediaControlButtons();
    showToast(isMuted ? 'Microphone muted' : 'Microphone unmuted', 'info');
}

// Toggle Camera
function toggleCamera() {
    if (!localStream) return;
    
    isCameraOff = !isCameraOff;
    localStream.getVideoTracks().forEach(track => {
        track.enabled = !isCameraOff;
    });
    
    updateMediaControlButtons();
    showToast(isCameraOff ? 'Camera turned off' : 'Camera turned on', 'info');
}

// Toggle Screen Share (Premium upgrade feature)
async function toggleScreenShare() {
    if (!currentCall) return;
    
    try {
        if (!isScreenSharing) {
            // Request screen share media
            screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
            
            // Listen for screen sharing stop trigger by native browser bar
            screenStream.getVideoTracks()[0].onended = () => {
                stopScreenSharingFlow();
            };
            
            // Switch current WebRTC call tracks
            replaceVideoTrack(screenStream.getVideoTracks()[0]);
            
            isScreenSharing = true;
            showToast('Sharing screen...', 'success');
        } else {
            stopScreenSharingFlow();
        }
    } catch (err) {
        console.error('Screen sharing failed:', err);
        showToast('Screen sharing was cancelled or denied.', 'error');
    }
    
    updateMediaControlButtons();
}

function stopScreenSharingFlow() {
    if (screenStream) {
        screenStream.getTracks().forEach(t => t.stop());
        screenStream = null;
    }
    
    // Fall back to original camera track
    if (localStream && localStream.getVideoTracks().length > 0) {
        replaceVideoTrack(localStream.getVideoTracks()[0]);
    }
    
    isScreenSharing = false;
    showToast('Screen sharing stopped', 'info');
    updateMediaControlButtons();
}

// Utility function to swap tracks dynamically inside RTCPeerConnection
function replaceVideoTrack(newTrack) {
    if (!currentCall || !currentCall.peerConnection) return;
    
    const senders = currentCall.peerConnection.getSenders();
    const videoSender = senders.find(sender => sender.track && sender.track.kind === 'video');
    
    if (videoSender) {
        videoSender.replaceTrack(newTrack);
        
        // Also update local mirroring display
        const localVideo = document.getElementById('local-video');
        localVideo.srcObject = new MediaStream([newTrack]);
        // Do not mirror screen share, only original user face camera
        localVideo.style.transform = isScreenSharing ? 'scaleX(1)' : 'scaleX(-1)';
    }
}

// Refresh style mappings of media buttons based on switches
function updateMediaControlButtons() {
    const micBtn = document.getElementById('btn-toggle-mic');
    const camBtn = document.getElementById('btn-toggle-camera');
    const screenBtn = document.getElementById('btn-share-screen');
    
    // Microphone Icon Toggle
    if (isMuted) {
        micBtn.classList.add('disabled');
        micBtn.innerHTML = '<i class="fa-solid fa-microphone-slash"></i>';
    } else {
        micBtn.classList.remove('disabled');
        micBtn.innerHTML = '<i class="fa-solid fa-microphone"></i>';
    }
    
    // Camera Icon Toggle
    if (isCameraOff) {
        camBtn.classList.add('disabled');
        camBtn.innerHTML = '<i class="fa-solid fa-video-slash"></i>';
    } else {
        camBtn.classList.remove('disabled');
        camBtn.innerHTML = '<i class="fa-solid fa-video"></i>';
    }
    
    // Screen Share Toggle
    if (isScreenSharing) {
        screenBtn.classList.add('active');
    } else {
        screenBtn.classList.remove('active');
    }
}


// --- 8. UI TIMERS & MISC UTILITIES ---

function startCallTimer() {
    stopCallTimer(); // reset if already running
    callStartTime = Date.now();
    
    callTimerInterval = setInterval(() => {
        const elapsed = Date.now() - callStartTime;
        const totalSecs = Math.floor(elapsed / 1000);
        const mins = Math.floor(totalSecs / 60).toString().padStart(2, '0');
        const secs = (totalSecs % 60).toString().padStart(2, '0');
        
        document.getElementById('call-duration').innerText = `${mins}:${secs}`;
    }, 1000);
}

function stopCallTimer() {
    if (callTimerInterval) {
        clearInterval(callTimerInterval);
        callTimerInterval = null;
    }
    document.getElementById('call-duration').innerText = '00:00';
}

function copyMyAddress() {
    const email = document.getElementById('my-peer-email').innerText;
    navigator.clipboard.writeText(email).then(() => {
        showToast('Call address copied to clipboard!', 'success');
        
        // Brief checkmark switch animation
        const icon = document.getElementById('copy-icon');
        icon.className = 'fa-solid fa-check';
        icon.style.color = '#10b981';
        setTimeout(() => {
            icon.className = 'fa-regular fa-copy';
            icon.style.color = '';
        }, 1500);
    }).catch(err => {
        console.error('Clipboard copy failed:', err);
    });
}

// Display float alert notifications
function showToast(message, type = 'info') {
    const toast = document.getElementById('notification-toast');
    const msgSpan = document.getElementById('toast-message');
    const icon = document.getElementById('toast-icon');
    
    msgSpan.innerText = message;
    
    // Reset icon and class types
    toast.className = `notification-toast active ${type}`;
    
    if (type === 'success') {
        icon.className = 'fa-solid fa-circle-check';
    } else if (type === 'error') {
        icon.className = 'fa-solid fa-triangle-exclamation';
    } else {
        icon.className = 'fa-solid fa-circle-info';
    }
    
    // Hide toast after 4 seconds
    setTimeout(() => {
        toast.classList.remove('active');
    }, 4000);
}

// Play synthesizer alert sound in browser (no static media files needed)
let audioCtx = null;
function playIncomingRingBeep() {
    try {
        if (!audioCtx) {
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
        
        // Single periodic beep (plays twice for notification ring)
        const playBeep = (delay, freq) => {
            setTimeout(() => {
                if (document.getElementById('incoming-call-modal').classList.contains('active')) {
                    const osc = audioCtx.createOscillator();
                    const gain = audioCtx.createGain();
                    
                    osc.connect(gain);
                    gain.connect(audioCtx.destination);
                    
                    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
                    gain.gain.setValueAtTime(0.08, audioCtx.currentTime); // Low volume
                    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.8);
                    
                    osc.start(audioCtx.currentTime);
                    osc.stop(audioCtx.currentTime + 0.8);
                }
            }, delay);
        };
        
        playBeep(0, 587.33);   // D5 note
        playBeep(200, 698.46); // F5 note
        playBeep(400, 880.00); // A5 note
        
        // Repeat call ring after 2.5 seconds if modal is still open
        setTimeout(() => {
            if (document.getElementById('incoming-call-modal').classList.contains('active')) {
                playIncomingRingBeep();
            }
        }, 2500);
        
    } catch (e) {
        console.warn('AudioContext beep failed:', e);
    }
}


// --- 9. DRAGGABLE LOCAL VIDEO WINDOW (Premium micro-interaction) ---

const dragItem = document.getElementById("local-video-wrapper");
let activeDrag = false;
let currentX;
let currentY;
let initialX;
let initialY;
let xOffset = 0;
let yOffset = 0;

dragItem.addEventListener("touchstart", dragStart, false);
dragItem.addEventListener("touchend", dragEnd, false);
dragItem.addEventListener("touchmove", drag, false);

dragItem.addEventListener("mousedown", dragStart, false);
dragItem.addEventListener("mouseup", dragEnd, false);
dragItem.addEventListener("mousemove", drag, false);

function dragStart(e) {
    if (e.type === "touchstart") {
        initialX = e.touches[0].clientX - xOffset;
        initialY = e.touches[0].clientY - yOffset;
    } else {
        initialX = e.clientX - xOffset;
        initialY = e.clientY - yOffset;
    }
    
    if (e.target === dragItem || dragItem.contains(e.target)) {
        activeDrag = true;
    }
}

function dragEnd(e) {
    initialX = currentX;
    initialY = currentY;
    activeDrag = false;
}

function drag(e) {
    if (activeDrag) {
        e.preventDefault();
        
        if (e.type === "touchmove") {
            currentX = e.touches[0].clientX - initialX;
            currentY = e.touches[0].clientY - initialY;
        } else {
            currentX = e.clientX - initialX;
            currentY = e.clientY - initialY;
        }

        xOffset = currentX;
        yOffset = currentY;

        setTranslate(currentX, currentY, dragItem);
    }
}

function setTranslate(xPos, yPos, el) {
    el.style.transform = `translate3d(${xPos}px, ${yPos}px, 0)`;
}
