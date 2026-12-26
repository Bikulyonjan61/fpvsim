# FPV drone simulator

Fly FPV drones in your browser. Nothing to install.

- Six drones and seven worlds, with real motor, propeller, battery and wind behaviour
- Build your own drone and your own world
- Obstacle avoidance, return home, flips and rolls
- Race rooms: up to 8 people race with a shared code, with a live ranking board
- Works on a computer, and on iPhone and Android

## Ways to fly

**On a computer.** Click **Fly**, then press T to take off. W A S D moves, Q and E turn, Space climbs, Shift descends, L lands. **File > Keys and tips** lists every key.

**With your phone as the controller.** On the computer, click **Phone** and point the phone's camera at the code. The phone becomes a controller with two joysticks and buttons. It works over Wi-Fi or mobile data. Keep the simulator open and in view on the computer.

**If it runs slowly.** While flying, open **Picture** in the panel on the left, or in the menu on a phone, and choose Light or Fastest. On Automatic the simulator does this by itself.

**On the phone alone.** Open the website on the phone, choose a world and a drone, and tap **Fly**. Two joysticks appear over the picture.

## Race with friends

1. Click **Room** (on a phone, **Race with friends**), type your name and press **Make a room**.
2. Give your friends the 5 character code, or send them the invite link. They can join from a computer or a phone.
3. Choose the course, laps and drone, then press **Start the race**.

Everyone flies the same course at the same time and sees the other drones. Fly through the glowing gates in order. After a crash you start again at your last gate. The board shows who is ahead during the race. Afterwards you see the results and the room's ranking, with points, wins and best times.

There are two courses. The obstacle course has hoops, slalom, gates and tunnels, 21 gates and about 600 m a lap. The race track has 17 gates and about 750 m a lap.

- The person who made the room must keep the page open, because the room runs in their browser. When they leave, the room and its ranking end.
- If you are cut off or reload the page, you go back to your seat in the room.
- Drones do not hit each other, and races have no wind and no obstacle avoidance, so that they are fair.
- Times come from each player's own browser, so play with people you trust.

There is no build step. Race rooms and the phone controller need the published https address. They cannot work when `index.html` is opened straight from the disk; everything else can.

## How the links work

Phones, computers and race rooms find each other through the free public [PeerJS](https://peerjs.com) server, then connect directly to each other. The phone's code holds a random address and key made in your browser. A room's code is its address, so only share it with people you want in the room. Nothing is contacted until someone clicks **Phone**, or makes or joins a room. In a room, everyone sees the name you typed. As in any direct link, your browser and the browser of the person who made the room can see each other's internet address.

Some school, office and mobile networks block direct links. If a phone or a friend cannot connect, try the same Wi-Fi or another network. To use your own PeerJS server, change `SERVER` at the top of `js/link.js`. To make links work on those networks too, put the details of a relay (a TURN server) in `RELAY` in the same file.

When you change a file, also change every `?v=` in `index.html` and `phone/index.html`, so that visitors do not get old and new files mixed.

Your worlds and drones are saved only in your own browser.

## Licences

The libraries and the font used here, with their licences, are listed in [THIRD-PARTY-LICENSES.txt](THIRD-PARTY-LICENSES.txt).
