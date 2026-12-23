# FPV drone simulator

Fly FPV drones in your browser. Nothing to install.

- Six drones and seven worlds, with real motor, propeller, battery and wind behaviour
- Build your own drone and your own world
- Obstacle avoidance, return home, flips and rolls
- Works on a computer, and on iPhone and Android

## Ways to fly

**On a computer.** Click **Fly**, then press T to take off. W A S D moves, Q and E turn, Space climbs, Shift descends, L lands. **File > Keys and tips** lists every key.

**With your phone as the controller.** On the computer, click **Phone** and point the phone's camera at the code. The phone becomes a controller with two joysticks and buttons. It works over Wi-Fi or mobile data. Keep the simulator open and in view on the computer.

**On the phone alone.** Open the website on the phone, choose a world and a drone, and tap **Fly**. Two joysticks appear over the picture.

There is no build step. The phone controller needs the published https address. It cannot work when `index.html` is opened straight from the disk; everything else can.

## How the phone link works

The computer and the phone find each other through the free public [PeerJS](https://peerjs.com) server, then connect directly to each other. The code holds a random address and key made in your browser. Nothing is contacted until someone clicks **Phone**.

Some school, office and mobile networks block direct links. If a phone does not connect, put both devices on the same Wi-Fi. To use your own PeerJS server, change `SERVER` at the top of `js/link.js`.

Your worlds and drones are saved only in your own browser.

## Licences

The libraries and the font used here, with their licences, are listed in [THIRD-PARTY-LICENSES.txt](THIRD-PARTY-LICENSES.txt).
