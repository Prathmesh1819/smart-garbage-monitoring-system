// ===============================
// WEBCAM CAPTURE (FIXED VERSION)
// ===============================
let capturedImageBase64 = "";

document.addEventListener("DOMContentLoaded", () => {
  const getLocationBtn = document.getElementById("getLocation");

if (getLocationBtn) {
  getLocationBtn.addEventListener("click", () => {
    if (!navigator.geolocation) {
      alert("Geolocation not supported");
      return;
    }

    navigator.geolocation.getCurrentPosition(
  async (position) => {
    const lat = position.coords.latitude;
    const lng = position.coords.longitude;

    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`
      );
      const data = await response.json();

      const address = data.display_name;

      const locationInput = document.getElementById("location");

      // Show readable address + keep map link
      locationInput.value = address;

      // OPTIONAL: store map link (better for admin)
      locationInput.dataset.mapLink = `https://www.google.com/maps?q=${lat},${lng}`;

      alert("Location detected successfully 📍");
    } catch (err) {
      alert("Failed to fetch location name");
      console.error(err);
    }
  },
  () => {
    alert("Location permission denied ❌");
  }
);
  });
}
  const video = document.getElementById("video");
  const canvas = document.getElementById("canvas");
  const openCameraBtn = document.getElementById("openCamera");
  const captureBtn = document.getElementById("captureImage");

  if (!openCameraBtn) return;

  openCameraBtn.addEventListener("click", async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        alert("Camera not supported in this browser");
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
  video: { facingMode: "environment" }
});
      video.srcObject = stream;
      video.style.display = "block";
      captureBtn.style.display = "inline-block";
    } catch (err) {
      console.error(err);
      alert("Camera permission denied or unavailable");
    }
  });

  captureBtn.addEventListener("click", () => {
    const ctx = canvas.getContext("2d");
    canvas.style.display = "none";

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    capturedImageBase64 = canvas.toDataURL("image/png");

    // Stop camera
    if (currentStream) {
  currentStream.getTracks().forEach(track => track.stop());
}
    video.style.display = "none";
    captureBtn.style.display = "none";

    const preview = document.getElementById("capturedPreview");
    const msg = document.getElementById("captureMsg");

    preview.src = capturedImageBase64;
    preview.style.display = "block";

    msg.style.display = "block";

  });
});

// ===============================
// Utility: Convert Image to Base64
// ===============================
function toBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ===============================
// REPORT SUBMISSION (Citizen Side)
// ===============================
const reportForm = document.getElementById("reportForm");

if (reportForm) {
  reportForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const name = document.getElementById("name").value;
    const locationInput = document.getElementById("location");
const location = locationInput.value;
const mapLink = locationInput.dataset.mapLink || "";
    const description = document.getElementById("description").value;
    const imageFile = document.getElementById("image").files[0];

    // 🔹 TEMP: auto waste classification (AI-simulated)
    const wasteType = document.getElementById("wasteType").value;

    if (!wasteType) {
      alert("Please select waste type");
      return;
    }

    try {
      let imageBase64 = capturedImageBase64;

      if (!imageBase64 && imageFile) {
        imageBase64 = await toBase64(imageFile);
      }


      await db.collection("reports").add({
  name,
  location,
  mapLink, // 🔥 NEW FIELD
  description,
  imageBase64,
  wasteType,
  status: "Pending",
  sanitized: false,
  sanitizationMethod: null,
  sanitizedAt: null,
  createdAt: firebase.firestore.FieldValue.serverTimestamp()
});

      alert("Report submitted successfully ♻️");
      reportForm.reset();

    } catch (error) {
      console.error("Error:", error);
      alert("Submission failed");
    }
  });
}

// ===============================
// ADMIN DASHBOARD LOGIC
// ===============================
const reportList = document.getElementById("reportList");

if (reportList) {
  db.collection("reports")
    .orderBy("createdAt", "desc")
    .onSnapshot((snapshot) => {

      reportList.innerHTML = `
        <tr>
          <th>Name</th>
          <th>Location</th>
          <th>Waste Type</th>
          <th>Description</th>
          <th>Image</th>
          <th>Status</th>
          <th>Action</th>
        </tr>
      `;

      snapshot.forEach((doc) => {
        const r = doc.data();

        let statusBadge = "🟡 Pending";
        if (r.status === "In Progress") statusBadge = "🔵 In Progress";
        if (r.status === "Cleaned") statusBadge = "🟢 Cleaned & Sanitized";

        const row = document.createElement("tr");
        row.innerHTML = `
  <td>${r.name}</td>
  <td>
  <a href="${r.mapLink || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(r.location)}`}" 
     target="_blank"
     style="color:#1e88e5; font-weight:bold;">
    📍 ${r.location}
  </a>
</td>
  <td><b>${r.wasteType}</b></td>
  <td>${r.description}</td>
  <td>
    ${r.imageBase64 ? `<img src="${r.imageBase64}" width="80" style="cursor:pointer"/>` : "No Image"}
  </td>

  <!-- STATUS -->
  <td>
    <span class="status-badge ${r.status === "Pending"
            ? "status-pending"
            : r.status === "In Progress"
              ? "status-progress"
              : "status-cleaned"
          }">
      ${r.status === "Pending"
            ? "🟡 Pending"
            : r.status === "In Progress"
              ? "🔵 In Progress"
              : "🟢 Cleaned & Sanitized"
          }
    </span>
  </td>

  <!-- ACTION -->
  <td>
    ${r.status === "Pending"
            ? `<button class="action-btn start" onclick="startCleanup('${doc.id}')">▶ Start</button>`
            : r.status === "In Progress"
              ? `<button class="action-btn clean" onclick="markSanitized('${doc.id}')">🧼 Sanitize</button>`
              : "✅ Done"
          }
  </td>
`;

        reportList.appendChild(row);
      });
    });
}

// ===============================
// ADMIN ACTIONS
// ===============================

// Step 1: Start cleanup
async function startCleanup(id) {
  await db.collection("reports").doc(id).update({
    status: "In Progress"
  });
}

// Step 2: Mark sanitized
async function markSanitized(id) {
  await db.collection("reports").doc(id).update({
    status: "Cleaned",
    sanitized: true,
    sanitizationMethod: "Chemical Spray",
    sanitizedAt: firebase.firestore.FieldValue.serverTimestamp()
  });

  alert("Area cleaned & sanitized 🧼");
}

// ===============================
// FULLSCREEN IMAGE PREVIEW
// ===============================
const modal = document.getElementById("imageModal");
const modalImg = document.getElementById("modalImage");
const closeModal = document.getElementById("closeModal");

if (reportList) {
  reportList.addEventListener("click", (e) => {
    if (e.target.tagName === "IMG") {
      modal.style.display = "flex";
      modalImg.src = e.target.src;
    }
  });
}

if (closeModal) {
  closeModal.onclick = () => (modal.style.display = "none");
}

window.onclick = (e) => {
  if (e.target === modal) modal.style.display = "none";
};

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") modal.style.display = "none";
});

// ===============================
// ANALYTICS DASHBOARD
// ===============================
const totalReportsEl = document.getElementById("totalReports");
const cleanedReportsEl = document.getElementById("cleanedReports");
const pendingReportsEl = document.getElementById("pendingReports");
const cleanScoreEl = document.getElementById("cleanScore");

if (totalReportsEl) {
  db.collection("reports").onSnapshot((snapshot) => {
    let total = 0;
    let cleaned = 0;
    let pending = 0;

    snapshot.forEach((doc) => {
      total++;
      const data = doc.data();

      if (data.status === "Cleaned") cleaned++;
      else pending++;
    });

    // Clean & Green Score (simple & explainable)
    const score = total === 0 ? 0 : Math.round((cleaned / total) * 100);

    totalReportsEl.innerText = total;
    cleanedReportsEl.innerText = cleaned;
    pendingReportsEl.innerText = pending;
    cleanScoreEl.innerText = score + "%";
  });
}
// ===============================
// WASTE TYPE ANALYTICS
// ===============================
const dryEl = document.getElementById("dryCount");
const wetEl = document.getElementById("wetCount");
const plasticEl = document.getElementById("plasticCount");
const hazardousEl = document.getElementById("hazardousCount");

if (dryEl) {
  db.collection("reports").onSnapshot((snapshot) => {
    let dry = 0, wet = 0, plastic = 0, hazardous = 0;

    snapshot.forEach((doc) => {
      const type = doc.data().wasteType;

      if (type === "Dry") dry++;
      if (type === "Wet") wet++;
      if (type === "Plastic") plastic++;
      if (type === "Hazardous") hazardous++;
    });

    dryEl.innerText = dry;
    wetEl.innerText = wet;
    plasticEl.innerText = plastic;
    hazardousEl.innerText = hazardous;
  });
}


let currentFacingMode = "environment";
let currentStream = null;

const switchBtn = document.getElementById("switchCamera");

openCameraBtn.addEventListener("click", async () => {
  try {
    currentStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: currentFacingMode }
    });

    video.srcObject = currentStream;
    video.style.display = "block";
    captureBtn.style.display = "inline-block";
    switchBtn.style.display = "inline-block";

  } catch (err) {
    alert("Camera error ❌");
  }
});

// 🔄 Switch Camera
if (switchBtn) {
  switchBtn.addEventListener("click", async () => {
    try {
      // Stop current camera
      if (currentStream) {
        currentStream.getTracks().forEach(track => track.stop());
      }

      // Toggle camera
      currentFacingMode =
        currentFacingMode === "environment" ? "user" : "environment";

      // Start new stream
      currentStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: currentFacingMode }
      });

      video.srcObject = currentStream;

    } catch (err) {
      alert("Unable to switch camera ❌");
    }
  });
}
