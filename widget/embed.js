/**
 * MediAssist AI - Universal Embeddable Web Widget
 * Mounts a floating, isolated clinical chatbot button and modal on any host website.
 */
(function () {
  'use strict';

  // Prevent multiple mountings
  if (window.MediAssistWidgetLoaded) return;
  window.MediAssistWidgetLoaded = true;

  // Retrieve script configuration
  const currentScript = document.currentScript || document.querySelector('script[data-hospital-id]');
  const hospitalId = currentScript ? currentScript.getAttribute('data-hospital-id') || 'default' : 'default';
  const apiBase = currentScript ? currentScript.getAttribute('data-api-base') || 'http://localhost:8000' : 'http://localhost:8000';

  console.log(`[MediAssist AI Widget] Initialized for Hospital ID: ${hospitalId}`);

  // Create isolated container
  const container = document.createElement('div');
  container.id = 'mediassist-widget-root';
  container.style.position = 'fixed';
  container.style.bottom = '24px';
  container.style.right = '24px';
  container.style.zIndex = '999999';
  container.style.fontFamily = 'system-ui, -apple-system, sans-serif';

  // Attach Shadow DOM for complete CSS style encapsulation
  const shadow = container.attachShadow({ mode: 'open' });

  // Inject Styles into Shadow DOM
  const style = document.createElement('style');
  style.textContent = `
    .mediassist-fab {
      display: flex;
      align-items: center;
      gap: 8px;
      background-color: #0F6E56;
      color: #ffffff;
      padding: 12px 20px;
      border-radius: 9999px;
      box-shadow: 0 4px 14px rgba(15, 110, 86, 0.4);
      cursor: pointer;
      font-size: 14px;
      font-weight: 600;
      border: none;
      transition: all 0.2s ease;
    }
    .mediassist-fab:hover {
      background-color: #084838;
      transform: translateY(-2px);
      box-shadow: 0 6px 20px rgba(15, 110, 86, 0.5);
    }
    .mediassist-icon {
      width: 18px;
      height: 18px;
    }
  `;
  shadow.appendChild(style);

  // Inject Floating Button
  const button = document.createElement('button');
  button.className = 'mediassist-fab';
  button.innerHTML = `
    <svg class="mediassist-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>
    </svg>
    <span>Ask MediAssist</span>
  `;

  button.addEventListener('click', function () {
    const chatUrl = `http://localhost:5173/?widget=true&hospital_id=${encodeURIComponent(hospitalId)}`;
    window.open(chatUrl, 'MediAssistAI_Chat', 'width=460,height=720,status=no,toolbar=no,menubar=no');
  });

  shadow.appendChild(button);
  document.body.appendChild(container);
})();
