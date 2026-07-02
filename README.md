# NexusCall - Premium WebRTC Video Calling with Google Authentication

NexusCall is a beautiful, dark-themed, glassmorphic single-page application that supports secure peer-to-peer audio/video calling, screen sharing, real-time text chat, and a custom interactive canvas particle background. It integrates Google Identity Services (GIS) directly on the client, requiring zero server-side database configuration or installation overhead.

---

## ⚡ Quick Start (Developer Mode)

To run the application immediately using your local Python installation:

1. **Launch the Server**:
   Double-click the **`start.bat`** file inside the project directory, or open your terminal and run:
   ```cmd
   python -m http.server 8000
   ```
2. **Access the Application**:
   Open **[http://localhost:8000](http://localhost:8000)** in your web browser.
3. **Test Video Calling (Zero Configuration)**:
   - Click the **Developer Login** tab.
   - Login as `alice@gmail.com` (Display Name: `Alice`).
   - Open a new **Incognito Window** or another browser and navigate to `http://localhost:8000`.
   - Go to the **Developer Login** tab and sign in as `bob@gmail.com` (Display Name: `Bob`).
   - In Alice's window, type `bob@gmail.com` in the recipient input field and click **Call Peer**.
   - Bob will receive an incoming call prompt. Click **Accept** to connect the peer-to-peer call!

---

## 🔑 Setting up Google Authentication

To enable production Google Authentication, you need a Google Developer Client ID:

1. Go to the [Google Cloud Console](https://console.cloud.google.com/).
2. Create a new project or select an existing one.
3. Search for **OAuth consent screen** in the navigation bar:
   - Choose **External** user type.
   - Fill in the required App Information and Developer Contact fields.
   - Add scopes (default `email` and `profile` are sufficient).
   - Save and return to the dashboard.
4. Go to **Credentials** -> Click **+ Create Credentials** -> Select **OAuth client ID**:
   - Application Type: **Web application**.
   - Name: `NexusCall Local`.
   - **Authorized JavaScript origins**: Add `http://localhost:8000` (and `http://127.0.0.1:8000` if desired).
   - Click **Create**.
5. Copy the generated **Client ID**.
6. Open NexusCall (`http://localhost:8000`), paste your Client ID in the **Google Client ID** configuration field in the login screen, and click **Apply Client ID**.
7. Now you can use the **Google Sign-In** tab to log in securely with any registered Google account!

---

## ✨ Features

- **P2P Video & Audio Call**: Connects directly via RTCPeerConnection over PeerJS cloud signaling.
- **Google Authentication**: Restricts usage to authorized users signed in with their official Google account.
- **Developer Bypass**: Easy testing between multiple tabs or local devices without needing cloud credentials first.
- **Screen Sharing**: Live track switching to share your screen mid-call with a single click.
- **In-Call Text Chat**: Exchange text messages through WebRTC DataConnections.
- **Floating PIP Video**: Drag and reposition your local video window anywhere on the screen during calls.
- **Synthesized Audio Ringer**: Plays dynamic browser audio beep rings for incoming connections (no external media file assets required).
- **Responsive Layout**: Designed with a high-end dark glassmorphism layout tailored for both mobile viewports and desktops.
