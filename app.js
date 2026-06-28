// State Management
let apiKey = localStorage.getItem('gemini_api_key') || '';
let currentModel = localStorage.getItem('gemini_model') || 'gemini-2.5-flash';
let generatedPolicyMarkdown = '';

// Reference Policies Data (Fallback local data for prompts)
const referencePolicies = [
  {
    name: "UNESCO",
    focus: "Human agency, K-12 age limits, privacy, and pedagogical validation."
  },
  {
    name: "Russell Group",
    focus: "AI literacy for students/staff, adaptation of teaching/assessment, academic integrity."
  },
  {
    name: "Stanford",
    focus: "Syllabus autonomy (default is prohibited), transparency/disclosure, process evaluation."
  },
  {
    name: "Tec de Monterrey",
    focus: "Ethics values, mandatory citation/declaration, student accountability for AI content."
  }
];

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
  // Populate settings if they exist
  if (apiKey) {
    document.getElementById('set-key').value = apiKey;
    document.getElementById('api-warning').style.display = 'none';
  } else {
    document.getElementById('api-warning').style.display = 'flex';
  }
  document.getElementById('set-model').value = currentModel;
});

// Tab Switching Logic
function switchTab(tabId) {
  const sections = ['generator', 'reviewer', 'settings'];
  
  sections.forEach(sec => {
    const sectionEl = document.getElementById(`section-${sec}`);
    const tabBtn = document.getElementById(`tab-btn-${sec}`);
    
    if (sec === tabId) {
      if (sec === 'settings') {
        sectionEl.style.display = 'block';
        sectionEl.classList.add('active');
      } else {
        sectionEl.style.display = 'grid';
        sectionEl.classList.add('active');
      }
      tabBtn.classList.add('active');
    } else {
      sectionEl.style.display = 'none';
      sectionEl.classList.remove('active');
      tabBtn.classList.remove('active');
    }
  });
}

// Show Toast Notification
function showToast(message, type = 'success') {
  const toast = document.getElementById('toast');
  const toastMsg = document.getElementById('toast-message');
  const toastIcon = document.getElementById('toast-icon');
  
  toastMsg.textContent = message;
  
  if (type === 'danger') {
    toast.classList.add('danger');
    toastIcon.innerHTML = `<path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />`;
  } else {
    toast.classList.remove('danger');
    toastIcon.innerHTML = `<path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />`;
  }
  
  toast.classList.add('show');
  
  setTimeout(() => {
    toast.classList.remove('show');
  }, 4000);
}

// Save Settings
function saveSettings(e) {
  e.preventDefault();
  const keyInput = document.getElementById('set-key').value.trim();
  const modelSelect = document.getElementById('set-model').value;
  
  if (!keyInput) {
    showToast('La clave API no puede estar vacía.', 'danger');
    return;
  }
  
  apiKey = keyInput;
  currentModel = modelSelect;
  
  localStorage.setItem('gemini_api_key', apiKey);
  localStorage.setItem('gemini_model', currentModel);
  
  document.getElementById('api-warning').style.display = 'none';
  showToast('Configuración guardada correctamente.');
  switchTab('generator');
}

// Call Gemini API
async function callGemini(prompt, systemInstruction = '', isJsonMode = false) {
  if (!apiKey) {
    showToast('Por favor, configura tu API Key de Gemini primero.', 'danger');
    switchTab('settings');
    throw new Error('API Key missing');
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${currentModel}:generateContent?key=${apiKey}`;
  
  const requestBody = {
    contents: [
      {
        parts: [
          { text: prompt }
        ]
      }
    ]
  };

  if (systemInstruction) {
    requestBody.systemInstruction = {
      parts: [
        { text: systemInstruction }
      ]
    };
  }

  if (isJsonMode) {
    requestBody.generationConfig = {
      responseMimeType: "application/json"
    };
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(requestBody)
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    const message = errData.error?.message || `HTTP error! status: ${response.status}`;
    throw new Error(message);
  }

  const data = await response.json();
  const outputText = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!outputText) {
    throw new Error('No se recibió respuesta del modelo.');
  }
  
  return outputText;
}

// Test API Connection
async function testConnection() {
  const btn = document.querySelector('#settings-form button[type="button"]');
  const originalText = btn.textContent;
  btn.textContent = 'Probando...';
  btn.disabled = true;
  
  const testKey = document.getElementById('set-key').value.trim();
  if (!testKey) {
    showToast('Ingresa una API Key para probar.', 'danger');
    btn.textContent = originalText;
    btn.disabled = false;
    return;
  }
  
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${testKey}`;
  
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: 'Di "Conexión exitosa"' }] }]
      })
    });
    
    if (response.ok) {
      showToast('¡Conexión establecida correctamente!');
    } else {
      const err = await response.json();
      throw new Error(err.error?.message || 'Error desconocido');
    }
  } catch (error) {
    showToast(`Conexión fallida: ${error.message}`, 'danger');
  } finally {
    btn.textContent = originalText;
    btn.disabled = false;
  }
}

// Generate Policy
async function generatePolicy(e) {
  e.preventDefault();
  
  if (!apiKey) {
    showToast('Configura tu API Key primero.', 'danger');
    switchTab('settings');
    return;
  }

  const submitBtn = document.getElementById('btn-generate-submit');
  const placeholder = document.getElementById('gen-placeholder');
  const loader = document.getElementById('gen-loader');
  const contentContainer = document.getElementById('gen-content-container');
  const outputDiv = document.getElementById('gen-policy-output');
  const actions = document.getElementById('gen-actions');
  
  const instName = document.getElementById('gen-name').value;
  const instLevel = document.getElementById('gen-level').value;
  const instValues = document.getElementById('gen-values').value;
  const allowed = document.getElementById('gen-allowed').value;
  const prohibited = document.getElementById('gen-prohibited').value;
  const lang = document.getElementById('gen-lang').value;
  
  placeholder.style.display = 'none';
  contentContainer.style.display = 'none';
  actions.style.display = 'none';
  loader.style.display = 'flex';
  submitBtn.disabled = true;

  const systemInstruction = `Eres un consultor experto en ética y uso de IA en el ámbito educativo. Tu objetivo es generar políticas institucionales claras, justas y pedagógicamente sólidas.
  Debes redactar el documento en el idioma solicitado por el código de idioma (${lang}).
  El documento debe tener un formato Markdown elegante y completo, incluyendo:
  - Título principal
  - Datos del documento (Versión, fecha de efectividad, institución)
  - 1. Declaración de principios éticos (basados en los valores de la institución si se proveen).
  - 2. Matriz de Niveles de Uso de IA (Nivel 0: Prohibido, Nivel 1: Apoyo menor, Nivel 2: Colaboración guiada, Nivel 3: Colaboración libre).
  - 3. Usos permitidos específicos (adaptados al nivel escolar).
  - 4. Usos prohibidos específicos y definición de deshonestidad académica vinculada a IA.
  - 5. Normas de privacidad de datos y propiedad intelectual.
  - 6. Guía y ejemplos de citación/declaración de uso de IA.
  - 7. Sanciones y proceso de revisión.
  
  Asegúrate de incorporar las mejores prácticas mundiales de la UNESCO (especialmente límites de edad y protección de datos si es colegio), el Russell Group (alfabetización en IA), Stanford (syllabus transparente) y el Tec de Monterrey (integridad obligatoria).`;

  const prompt = `Por favor, genera la política de uso de IA para:
  - Nombre de la institución: ${instName}
  - Nivel Educativo: ${instLevel === 'colegio' ? 'Educación Básica y Media (Colegio / K-12)' : instLevel === 'investigacion' ? 'Centro de Investigación' : 'Educación Superior (Universidad)'}
  - Valores de Integridad: ${instValues || 'Integridad, Responsabilidad, Transparencia, Aprendizaje'}
  - Usos Permitidos Adicionales: ${allowed || 'Lluvia de ideas, corrección lingüística, explicaciones conceptuales'}
  - Usos Prohibidos Adicionales: ${prohibited || 'Fraude directo, no citar el uso, introducir datos personales'}
  - Idioma en el que debes responder: ${lang === 'es' ? 'Español' : lang === 'en' ? 'Inglés' : lang === 'pt' ? 'Portugués' : 'Francés'}
  
  Genera la política completa y bien estructurada.`;

  try {
    const result = await callGemini(prompt, systemInstruction);
    generatedPolicyMarkdown = result;
    
    // Render Markdown as HTML
    outputDiv.innerHTML = parseMarkdown(result);
    
    loader.style.display = 'none';
    contentContainer.style.display = 'block';
    actions.style.display = 'flex';
  } catch (error) {
    showToast(`Error al generar la política: ${error.message}`, 'danger');
    loader.style.display = 'none';
    placeholder.style.display = 'flex';
  } finally {
    submitBtn.disabled = false;
  }
}

// Review Policy
async function reviewPolicy(e) {
  e.preventDefault();

  if (!apiKey) {
    showToast('Configura tu API Key primero.', 'danger');
    switchTab('settings');
    return;
  }

  const submitBtn = document.querySelector('#reviewer-form button[type="submit"]');
  const placeholder = document.getElementById('rev-placeholder');
  const loader = document.getElementById('rev-loader');
  const contentContainer = document.getElementById('rev-content-container');
  
  const policyText = document.getElementById('rev-text').value;
  const framework = document.getElementById('rev-framework').value;
  const lang = document.getElementById('rev-lang').value;

  placeholder.style.display = 'none';
  contentContainer.style.display = 'none';
  loader.style.display = 'flex';
  submitBtn.disabled = true;

  const systemInstruction = `Eres un auditor académico experto encargado de evaluar políticas institucionales de Inteligencia Artificial.
  Analiza la política proveída por el usuario comparándola rigurosamente contra el marco seleccionado (${framework}).
  Debes evaluar la política y retornar tu veredicto obligatoriamente en formato JSON utilizando el esquema exacto detallado abajo.
  Toda la respuesta del JSON debe estar traducida al idioma solicitado (${lang}).
  
  Esquema JSON:
  {
    "score": (número entre 0 y 100 indicando el grado de cumplimiento y robustez),
    "summary": "Resumen ejecutivo del diagnóstico (máximo 4 líneas)",
    "findings": [
      {
        "category": "success" (para fortalezas), "warning" (para brechas de mediana importancia) o "danger" (para omisiones críticas o riesgos graves),
        "title": "Título del hallazgo (breve)",
        "desc": "Explicación detallada del hallazgo",
        "rec": "Recomendación específica de redacción o acción para mejorar la política"
      }
    ]
  }
  
  No incluyas explicaciones de texto fuera del JSON. Devuelve únicamente el objeto JSON válido.`;

  const prompt = `Analiza la siguiente política bajo el marco "${framework}":
  
  "${policyText}"
  
  Por favor, responde en el idioma de evaluación solicitado: ${lang === 'es' ? 'Español' : lang === 'en' ? 'Inglés' : lang === 'pt' ? 'Portugués' : 'Francés'}.`;

  try {
    const jsonResponseText = await callGemini(prompt, systemInstruction, true);
    
    // Parse the JSON output
    const data = JSON.parse(jsonResponseText);
    
    // Set score ring representation
    const score = Math.min(100, Math.max(0, parseInt(data.score) || 0));
    const scoreRing = document.getElementById('score-ring');
    const scoreNumber = document.getElementById('score-number');
    
    // Update gauge dashoffset
    // stroke-dasharray = 251.2 (for r=40: 2 * PI * 40 = 251.3)
    const offset = 251.2 - (251.2 * score) / 100;
    scoreRing.style.strokeDashoffset = offset;
    scoreNumber.textContent = `${score}%`;
    
    // Set ring color according to score
    if (score >= 85) {
      scoreRing.style.stroke = 'var(--success)';
    } else if (score >= 60) {
      scoreRing.style.stroke = 'var(--warning)';
    } else {
      scoreRing.style.stroke = 'var(--danger)';
    }

    // Fill Summary
    document.getElementById('score-summary-desc').textContent = data.summary || '';
    
    // Build Cards
    const detailsContainer = document.getElementById('rev-details-list');
    detailsContainer.innerHTML = '';
    
    if (data.findings && data.findings.length > 0) {
      data.findings.forEach(f => {
        const card = document.createElement('div');
        card.className = `review-card ${f.category}`;
        
        let icon = '';
        if (f.category === 'success') {
          icon = `<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>`;
        } else if (f.category === 'warning') {
          icon = `<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>`;
        } else {
          icon = `<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>`;
        }
        
        card.innerHTML = `
          <div class="review-card-title">
            ${icon}
            <span>${f.title}</span>
          </div>
          <div class="review-card-desc">${f.desc}</div>
          <div class="review-card-rec">
            <strong>Sugerencia de Mejora:</strong>
            ${f.rec}
          </div>
        `;
        detailsContainer.appendChild(card);
      });
    } else {
      detailsContainer.innerHTML = '<p style="color: var(--text-muted);">No se encontraron observaciones específicas.</p>';
    }

    loader.style.display = 'none';
    contentContainer.style.display = 'block';
  } catch (error) {
    showToast(`Error al analizar la política: ${error.message}`, 'danger');
    loader.style.display = 'none';
    placeholder.style.display = 'flex';
  } finally {
    submitBtn.disabled = false;
  }
}

// Simple Markdown Parser
function parseMarkdown(md) {
  let html = md;
  
  // Headers
  html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
  html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
  html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');
  
  // Blockquotes
  html = html.replace(/^\> (.*$)/gim, '<blockquote>$1</blockquote>');
  
  // Bold
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  
  // Unordered list
  html = html.replace(/^\s*\-\s+(.*$)/gim, '<li>$1</li>');
  // Wrap list items
  html = html.replace(/(<li>.*<\/li>)/gms, '<ul>$1</ul>');
  // Clean nested list issues (oversimplified but works for clean MD output)
  html = html.replace(/<\/ul>\s*<ul>/g, '');

  // Ordered list
  html = html.replace(/^\s*\d+\.\s+(.*$)/gim, '<li>$1</li>');
  
  // Paragraphs (excluding tags)
  html = html.split('\n').map(line => {
    line = line.trim();
    if (!line) return '';
    if (line.startsWith('<h') || line.startsWith('<ul') || line.startsWith('<ol') || line.startsWith('<li') || line.startsWith('<block') || line.startsWith('</')) {
      return line;
    }
    return `<p>${line}</p>`;
  }).join('\n');
  
  return html;
}

// Copy to Clipboard Utility
function copyPolicyToClipboard() {
  if (!generatedPolicyMarkdown) return;
  
  navigator.clipboard.writeText(generatedPolicyMarkdown)
    .then(() => showToast('Copiado al portapapeles con éxito.'))
    .catch(err => showToast('Error al copiar al portapapeles', 'danger'));
}

// Download Markdown Utility
function downloadPolicyAsMarkdown() {
  if (!generatedPolicyMarkdown) return;
  
  const blob = new Blob([generatedPolicyMarkdown], { type: 'text/markdown;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', 'politica_uso_ia_educacion.md');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
