/*
 * Generates the static, versioned Open Graph image from the approved local logo.
 * This runs on demand and is intentionally not part of the production build.
 */
const fs = require("node:fs");
const path = require("node:path");
const { createCanvas, loadImage } = require("../../Backend/node_modules/canvas");

const WIDTH = 1200;
const HEIGHT = 630;
const ROOT = path.resolve(__dirname, "..");
const logoPath = path.join(ROOT, "src", "assets", "images", "jay-gurudevv-logo.jpg");
const outputPath = path.join(ROOT, "public", "social-preview-green-v2.png");

function roundedRect(context, x, y, width, height, radius) {
  const safeRadius = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + safeRadius, y);
  context.arcTo(x + width, y, x + width, y + height, safeRadius);
  context.arcTo(x + width, y + height, x, y + height, safeRadius);
  context.arcTo(x, y + height, x, y, safeRadius);
  context.arcTo(x, y, x + width, y, safeRadius);
  context.closePath();
}

function drawText(context, text, x, y, lineHeight) {
  for (const line of text.split("\n")) {
    context.fillText(line, x, y);
    y += lineHeight;
  }
}

async function main() {
  const canvas = createCanvas(WIDTH, HEIGHT);
  const context = canvas.getContext("2d");
  const logo = await loadImage(logoPath);

  context.fillStyle = "#073D2A";
  context.fillRect(0, 0, WIDTH, HEIGHT);

  context.fillStyle = "#0B5036";
  context.beginPath();
  context.arc(1130, -35, 265, 0, Math.PI * 2);
  context.fill();
  context.globalAlpha = 0.38;
  context.fillStyle = "#FFC928";
  context.beginPath();
  context.arc(1165, 590, 155, 0, Math.PI * 2);
  context.fill();
  context.globalAlpha = 1;

  context.fillStyle = "#FFC928";
  context.fillRect(0, 0, WIDTH, 12);
  context.fillRect(0, HEIGHT - 12, WIDTH, 12);

  roundedRect(context, 66, 176, 510, 190, 18);
  context.fillStyle = "#FFFFFF";
  context.fill();
  const logoWidth = 458;
  const logoHeight = logoWidth * (logo.height / logo.width);
  context.drawImage(logo, 92, 176 + (190 - logoHeight) / 2, logoWidth, logoHeight);

  context.fillStyle = "#FFC928";
  context.font = "700 21px Arial, sans-serif";
  context.fillText("JAY GURUDEVV ELECTRIICALS", 654, 174);

  context.fillStyle = "#FFFFFF";
  context.font = "700 47px Arial, sans-serif";
  drawText(context, "Electrical products\nfor homes & business", 654, 250, 57);

  context.fillStyle = "#F7F3E8";
  context.font = "400 22px Arial, sans-serif";
  drawText(context, "Lighting, appliances and electrical solutions\nPalanpur, Gujarat", 654, 392, 28);

  context.fillStyle = "#FFC928";
  context.fillRect(654, 458, 82, 6);
  context.fillStyle = "#FFFFFF";
  context.font = "700 18px Arial, sans-serif";
  context.fillText("jaygurudevelectricals.com", 654, 510);

  fs.writeFileSync(outputPath, canvas.toBuffer("image/png"));
  console.log(`Generated ${outputPath}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
