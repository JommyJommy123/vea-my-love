const video = document.getElementById('video');
const canvas = document.getElementById('canvas');
const snapBtn = document.getElementById('snap-btn');
const saveBtn = document.getElementById('save-btn');
const clearBtn = document.getElementById('clear-btn');
const gallery = document.getElementById('gallery');
const countdown = document.getElementById('countdown');
const timerButtons = document.querySelectorAll('.timer-btn');
const strip3Btn = document.getElementById('strip-3-btn');
const strip4Btn = document.getElementById('strip-4-btn');

let lastCapturedBlob = null;
let selectedTimerSeconds = null;

// 1. Request access to the user's webcam
async function initCamera() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ 
            video: { width: 640, height: 480 }, 
            audio: false 
        });
        video.srcObject = stream;
    } catch (err) {
        console.error("Error accessing webcam: ", err);
        alert("Could not access the camera. Make sure you are using HTTPS or localhost, and have given permission.");
    }
}

function setTimer(seconds) {
    selectedTimerSeconds = seconds;
    timerButtons.forEach((button) => {
        button.classList.toggle('active', Number(button.dataset.seconds) === seconds);
    });

    if (seconds === 0) {
        strip3Btn.disabled = true;
        strip4Btn.disabled = true;
        snapBtn.disabled = false;
        saveBtn.disabled = false;
        countdown.textContent = '';
        countdown.classList.remove('visible');
    } else {
        strip3Btn.disabled = false;
        strip4Btn.disabled = false;
        snapBtn.disabled = false;
        saveBtn.disabled = false;
    }
}

function addImageToGallery(dataUrl) {
    const img = document.createElement('img');
    img.src = dataUrl;
    img.alt = 'Photobooth Snapshot';
    gallery.prepend(img);
    clearBtn.disabled = false;
}

function clearGallery() {
    gallery.replaceChildren();
    lastCapturedBlob = null;
    clearBtn.disabled = true;
}

async function captureCurrentFrame() {
    const context = canvas.getContext('2d');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
        (navigator.maxTouchPoints && navigator.maxTouchPoints > 1);

    context.save();
    if (isMobile) {
        context.translate(canvas.width, 0);
        context.scale(-1, 1);
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    context.restore();

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.95));
    const dataUrl = canvas.toDataURL('image/jpeg');

    return { blob, dataUrl };
}

// 2. Capture a single photo and add it to the gallery
async function takeSnapshot() {
    await runCountdown(1, 1);
    const { blob, dataUrl } = await captureCurrentFrame();
    lastCapturedBlob = blob;
    addImageToGallery(dataUrl);
}

async function saveBlob(blob, fileName) {
    if (!blob) {
        return false;
    }

    try {
        const file = new File([blob], fileName, { type: 'image/jpeg' });
        const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
            (navigator.maxTouchPoints && navigator.maxTouchPoints > 1);

        if (isMobile && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
                files: [file],
                title: 'Vea Photobooth',
                text: 'My photo from Vea Photobooth'
            });
            return true;
        }

        if ('showSaveFilePicker' in window) {
            const fileHandle = await window.showSaveFilePicker({
                suggestedName: fileName,
                types: [{
                    description: 'JPEG image',
                    accept: { 'image/jpeg': ['.jpg', '.jpeg'] }
                }]
            });

            const writable = await fileHandle.createWritable();
            await writable.write(blob);
            await writable.close();
            return true;
        }

        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return true;
    } catch (error) {
        if (error && (error.name === 'AbortError' || error.name === 'NotAllowedError')) {
            console.log('Phone share or save canceled by user.');
            return false;
        }

        console.error('Unable to save image:', error);
        return false;
    }
}

// 3. Save the most recent single photo
async function saveLatestPhoto() {
    if (!lastCapturedBlob) {
        alert('Take a photo first before saving.');
        return;
    }

    const saved = await saveBlob(lastCapturedBlob, `vea-photo-${Date.now()}.jpg`);
    if (saved) {
        clearGallery();
    }
}

function loadImageFromDataUrl(dataUrl) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = dataUrl;
    });
}

async function buildStripCanvas(imageDataUrls) {
    const stripCanvas = document.createElement('canvas');
    const frameWidth = 360;
    const frameHeight = 270;
    const gap = 16;
    const padding = 18;
    const totalWidth = frameWidth + (padding * 2);
    const totalHeight = imageDataUrls.length * frameHeight + (imageDataUrls.length - 1) * gap + (padding * 2);

    stripCanvas.width = totalWidth;
    stripCanvas.height = totalHeight;

    const context = stripCanvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, stripCanvas.width, stripCanvas.height);

    for (let index = 0; index < imageDataUrls.length; index += 1) {
        const img = await loadImageFromDataUrl(imageDataUrls[index]);
        const x = padding;
        const y = padding + (index * (frameHeight + gap));
        context.drawImage(img, x, y, frameWidth, frameHeight);
    }

    return stripCanvas;
}

async function triggerStripCapture(count) {
    if (!video || !video.videoWidth) {
        alert('Camera is not ready yet.');
        return;
    }

    if (!selectedTimerSeconds || selectedTimerSeconds === 0) {
        alert('Choose 3s Timer or 10s Timer before taking a strip.');
        return;
    }

    strip3Btn.disabled = true;
    strip4Btn.disabled = true;
    snapBtn.disabled = true;

    const imageDataUrls = [];

    for (let i = 0; i < count; i += 1) {
        await runCountdown(i + 1, count);
        const { dataUrl } = await captureCurrentFrame();
        imageDataUrls.push(dataUrl);
        addImageToGallery(dataUrl);

        if (i < count - 1) {
            await wait(500);
        }
    }

    const stripCanvas = await buildStripCanvas(imageDataUrls);
    const stripBlob = await new Promise((resolve) => stripCanvas.toBlob(resolve, 'image/jpeg', 0.95));
    lastCapturedBlob = stripBlob;

    strip3Btn.disabled = false;
    strip4Btn.disabled = false;
    snapBtn.disabled = false;

    const saved = await saveBlob(stripBlob, `vea-strip-${Date.now()}.jpg`);
    if (saved) {
        clearGallery();
    }
}

function wait(milliseconds) {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function runCountdown(poseNumber, totalPoses) {
    if (!selectedTimerSeconds || selectedTimerSeconds === 0) {
        countdown.classList.remove('visible');
        countdown.textContent = '';
        return;
    }

    countdown.classList.add('visible');

    for (let seconds = selectedTimerSeconds; seconds > 0; seconds -= 1) {
        countdown.textContent = seconds;
        await wait(1000);
    }

    countdown.classList.remove('visible');
    countdown.textContent = '';
}

// Event Listeners
snapBtn.addEventListener('click', takeSnapshot);
saveBtn.addEventListener('click', saveLatestPhoto);
clearBtn.addEventListener('click', clearGallery);
strip3Btn.addEventListener('click', () => triggerStripCapture(3));
strip4Btn.addEventListener('click', () => triggerStripCapture(4));
timerButtons.forEach((button) => {
    button.addEventListener('click', () => setTimer(Number(button.dataset.seconds)));
});

// Initialize camera on page load
initCamera();