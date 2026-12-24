# A daily ride on YouTube

Open the site with `?live` and it becomes a picture for a stream: no controls, today's train, the time in India, the next station and the countdown. The camera changes by itself.

- Wide, for YouTube: `https://indiabullettrain.deepak16031.workers.dev/?live`
- Upright, for Shorts and Reels: the same address in a tall window. The layout follows the shape of the window.

## Before the first stream
YouTube asks for a verified phone number, and then the first stream can take 24 hours to be allowed. Do that a day early: youtube.com/verify.

## Setting up OBS (free, obsproject.com)
1. Open the `?live` address in Chrome, in its own window, and press Control+Command+F for full screen (F11 on Windows).
2. In OBS add a source: **macOS Screen Capture**, method "Window Capture", and choose that Chrome window (on Windows: **Window Capture**).
3. Settings, Video: 1920x1080, 30 frames a second. Settings, Output: about 6,000 kbps.
4. Settings, Stream: YouTube, and connect the account. Then Start Streaming.
5. Click once on the Chrome window: browsers keep a page silent until then.

OBS also has a Browser source that takes the address directly (1920 wide, 1080 high). It is simpler, but in some setups it draws 3D slowly. Try it, and keep the Chrome window if it stutters.

Keep the computer awake and plugged in: `caffeinate -d` in the Terminal on a Mac.

## Which train
The train leaves Mumbai at 12 and 6, and Sabarmati at 3 and 9, morning and evening. A trip takes 2 hours 37 minutes. In the pause at the end of the line the picture visits building sites and stations, and the page loads itself afresh.

**One trip a day is a better start than a stream without end.** The 3 pm from Sabarmati has daylight and reaches Mumbai in golden light at 5:37 pm. The 6 pm from Mumbai starts at dusk and runs past the city lights, when more people are at home. (The sun in the model is always that of late December.) Start five minutes early and stop when the train has arrived. YouTube's rules against repetitive content can hit channels that show the same thing around the clock; one titled ride a day, with you in the chat, is a programme.

## Words for the stream
- Title: `Mumbai to Ahmedabad by bullet train, in 3D: today's 6 pm ride (simulation)`
- Description: `A simulated ride on a real-scale 3D model of the Mumbai to Ahmedabad high-speed line. No trains run on the line yet. White parts are built, orange parts are not. Ride along on the same train: https://indiabullettrain.deepak16031.workers.dev/s/today/`

Keep the word "simulation" in the title: without it the stream could be taken for real footage. YouTube Studio also has a question about AI use, for realistic scenes that did not happen (support.google.com/youtube/answer/14328491). This is a 3D animation, and clearly animated scenes are exempt; read the question yourself, and when in doubt answer yes.
