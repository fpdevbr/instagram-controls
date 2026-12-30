# Instagram Controls

Adds a control bar to videos on instagram.com: feed, reels, stories, post dialogs, profile pages, messages and embeds.

- Seek bar with current time and duration
- Play and pause
- Volume slider and mute
- Speed from 0.25x to 3x
- $/? button that opens the popup for donations and feedback
- Pin button to keep the bar always visible (otherwise it appears on mouse movement over the video)
- Instagram's own mute button is removed, and the controls copy its style
- Instagram's tagged people button moves into the control row

Volume, mute and speed are remembered and applied to the next videos.

## Languages

English (US) and Portuguese (Brazil), following the browser's language. Other languages get English. The strings are in `_locales/`.

## Donations

Clicking the toolbar icon opens a popup with Pix. The donor picks a Pix value by typing it or with the slider (R$ 5 by default), and the QR code updates to match. The details are in `donate-config.js`.

The QR code is drawn by [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 1.4.4 by Kazuhiko Arase (MIT license), bundled in `vendor/`.

## Feedback

**Send feedback** opens a form inside the popup. Only the message and the extension version are sent, by [Web3Forms](https://web3forms.com) to the email registered for `feedbackKey` in `donate-config.js`. See the [privacy policy](PRIVACY.md). You can also write to fpdevbr@gmail.com.

## Install in Brave

1. Open `brave://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select this folder.
4. Reload any open Instagram tabs.

After editing the code, click the reload icon on the extension card, then reload the Instagram tab.

## Notes

- Videos narrower than 200px (thumbnails, small previews) get no bar.
- The extension requests the `storage` permission and access to `api.web3forms.com`. The controls make no network requests. The popup contacts Web3Forms only when you send feedback.

## License

[MIT](LICENSE). The bundled QR code library in `vendor/` keeps its own MIT notice.
