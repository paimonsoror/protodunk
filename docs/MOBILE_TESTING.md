# Mobile testing

## Devices

| Device | Browser | Status |
| --- | --- | --- |
| Pixel 11 Pro Fold, folded | Chrome | Played, 5 runs named in the logs. WebGL 2, 79 to 111 fps |
| An iPhone, model not known | Safari | Opened by a tester. It did not go sideways or full screen, because Safari allows neither. The page now turns itself, which has not been tried on a real iPhone |
| A mid-range Android phone | Chrome | Not tested |

## First session, about 10 minutes

1. Open the link, turn the phone sideways and press Play. Note anything confusing before the first throw.
2. Play three rounds with Reed. Do you want a fourth?
3. Open the game with `?tune` after the address. Move **Pull length** until throws feel right, and note the number.
4. Play one round each with Basketball and Lodestone. Can you feel the difference?
5. On the results screen, note the line at the bottom (graphics, fps). Press **Copy test log** and paste it into a message.
6. Send yourself a challenge link and open it.

## On an iPhone

1. Open the link with the phone upright and the rotation lock on. The game should lie on its side. Turn the phone so the camera is on the left.
2. Play a round. Does the ball go where you pull? Does Safari ever slide the page, or go back?
3. Can you press Pause without hitting Safari's own bar?
4. Turn the rotation lock off and turn the phone during a round. The picture should turn back and keep playing.
5. From Safari's Share menu choose **Add to Home Screen**, and open it from there. The bars should be gone, with nothing under the camera.
6. Press **Copy test log** after a round and paste it into a message.

## Watch for

- Edge swipes going back a page while you aim
- Text or buttons under the camera or rounded corners
- Sound missing, late or too loud
- The phone getting hot, or the picture getting softer during a round
- A call or notification during a round: it should pause
