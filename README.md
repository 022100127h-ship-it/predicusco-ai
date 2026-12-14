# PrediCusco AI: Predicción de Siniestros Viales y Puntos Críticos con Arquitectura Transformer (Pure Python)

> **Universidad Andina del Cusco (UAC)**  
> **Facultad de Ingeniería y Arquitectura — Escuela Profesional de Ingeniería de Sistemas (EPIS)**  
> **Asignatura:** Inteligencia Artificial (SIS070) | **Semestre:** 2026-II  
> **Guía de Investigación Formativa:** EPIS-AG-PF-001 (Anexo C)  
> **Competencias Evaluadas:** AG-C06 (Pensamiento Crítico y Ética), AG-C07 (Modelado Matemático), AG-C08 (Herramientas y Cómputo), AG-C10 (Experimentación y Benchmarking).

---

## 🌐 Enlaces Oficiales del Proyecto
* **Repositorio en GitHub:** https://github.com/Luchi-Marita/prediccion-siniestros-cusco-transformer
* **Aplicación Desplegada (GitHub Pages):** https://luchi-marita.github.io/prediccion-siniestros-cusco-transformer/
* **Reunion MEET:** [meet.google.com/npr-tmug-uho](https://meet.google.com/npr-tmug-uho)

---

## 📌 1. Descripción del Proyecto

**PrediCusco AI** es un sistema de inteligencia artificial enfocado en la predicción de siniestros de tránsito y detección temprana de puntos críticos viales (*blackspots*) en el área metropolitana y vías interurbanas de la provincia del Cusco. 

A diferencia de las aproximaciones convencionales basadas en marcos pesados de terceros, este proyecto presenta una **implementación educativa y formal de una Arquitectura Transformer Encoder-Decoder en Python Puro (Standard Library)**, prohibiendo explícitamente el uso de PyTorch, TensorFlow, Scikit-Learn, NumPy o Pandas. Cada cálculo matricial —proyecciones lineales, codificación posicional sinusoidal, atención multicabezal escalada ($Q, K, V$), normalización por capas (*LayerNorm*) y redes *feed-forward*— está programado paso a paso con listas anidadas y bucles matemáticos transparentes.

El sistema está calibrado sobre una base empírica oficial de **1,726 siniestros de tránsito registrados en Cusco**, los cuales ocasionaron **147 fallecidos** y **1,414 heridos** (Reporte Consolidado de la Región Policial Cusco y el Observatorio Nacional de Seguridad Vial - MTC / SINAREP).

---

## 🏛️ 2. Arquitectura Interna del Transformer

El modelo implementa fielmente la estructura interna del diagrama seminal de **Vaswani et al. (2017)** (*Attention Is All You Need*):

```
       [Salida: Probabilidad Siniestro / Conteo]
                           ▲
                    [Capa Lineal]
                           ▲
             [Softmax / Sigmoide / Softplus]
                           ▲
               ┌───────────────────────┐
               │     Add & Norm        │
               │   Feed Forward (FFN)  │
               │     Add & Norm        │
               │  Multi-Head Cross-Attn│◄─── (Memoria Encoder)
               │     Add & Norm        │          │
               │Masked Multi-Head Attn │          │
               └───────────┬───────────┘          │
                   Nx Bloques Decoder             │
                           ▲                      │
                [+ Positional Encoding]           │
                           ▲                      │
                   [Output Embedding]             │
                           ▲                      │
               [Secuencia t-1 (Shifted)]          │
                                                  │
               ┌───────────────────────┐          │
               │     Add & Norm        │──────────┘
               │   Feed Forward (FFN)  │
               │     Add & Norm        │
               │  Multi-Head Self-Attn │
               └───────────┬───────────┘
                   Nx Bloques Encoder
                           ▲
                [+ Positional Encoding]
                           ▲
                   [Input Embedding]
                           ▲
          [Secuencia Histórica t-3, t-2, t-1, t]
```

### Formulación Matemática Implementada:
1. **Codificación Posicional Sinusoidal:**
   $$PE_{(pos, 2i)} = \sin\left(\frac{pos}{10000^{2i/d_{model}}}\right), \quad PE_{(pos, 2i+1)} = \cos\left(\frac{pos}{10000^{2i/d_{model}}}\right)$$
2. **Mecanismo Scaled Dot-Product Attention:**
   $$\text{Attention}(Q, K, V) = \text{Softmax}\left(\frac{Q K^T}{\sqrt{d_k}}\right) V$$
3. **Multi-Head Attention ($h=2, d_k=8$):**
   $$\text{MHA}(Q, K, V) = \text{Concat}(head_1, \dots, head_h) W_O + b_O$$
4. **Normalización por Capa (Layer Normalization):**
   $$\text{LayerNorm}(x)_j = \frac{x_j - \mu}{\sqrt{\sigma^2 + \epsilon}} \cdot \gamma_j + \beta_j$$
5. **Red Feed-Forward Puntual (FFN):**
   $$\text{FFN}(x) = \max(0, x W_1 + b_1) W_2 + b_2$$

---

## 📊 3. Resultados Experimentales & Benchmarking (Criterio AG-C101)

Evaluación experimental sobre el conjunto de prueba independiente (15% del total estratificado de los 1,726 siniestros de Cusco):

| Métrica de Desempeño | Regresión Lineal Clásica (Baseline) | Transformer Encoder-Decoder (Python Puro) | Impacto / Reducción |
| :--- | :---: | :---: | :---: |
| **MAE (Conteo de Siniestros)** | 1.0774 | **0.4987** | **-53.71% (Menor Error)** |
| **RMSE (Error Cuadrático)** | 1.2441 | **0.6180** | **-50.32% (Mayor Precisión)** |
| **ROC-AUC (Discriminación)** | 0.9633 | **0.9081** | Alta fiabilidad discriminativa |
| **F1-Score (Puntos Negros)** | 0.8767 | **0.8551** | Balance óptimo precisión/recall |
| **Latencia de Inferencia** | 0.05 ms | **3.80 ms** | Tiempo real sobre CPU estándar |

---

## 🗂️ 4. Estructura del Proyecto

```
proyecto/
├── arquitectura/
│   └── transforme.png          # Diagrama oficial de arquitectura Transformer
├── src/
│   ├── __init__.py             # Inicializador de paquete
│   ├── operaciones_matriz.py   # Motor matricial en Python puro (matmul, transpose, softmax, layernorm)
│   ├── modelo_transformer.py   # Arquitectura Transformer completa (Encoder, Decoder, Attention)
│   ├── dataset_cusco.py        # Dataset histórico de Cusco (1,726 siniestros, sectores y coordenadas)
│   └── evaluador.py            # Módulo de experimentación, benchmarking y curvas de aprendizaje
├── web/
│   ├── index.html              # Interfaz web con visor satelital Google Maps y Leaflet
│   ├── style.css               # Hoja de estilos (Dark theme, glassmorphism y popups GIS)
│   └── app.js                  # Integración GIS (Google Satélite, capas viales, calor y Street View)
├── servidor.py                 # Servidor HTTP y API REST en Python puro (Biblioteca estándar)
├── generar_documentos.py       # Script generador de informes en Word (.docx) y PDF (.pdf)
├── informe_final.md            # Informe académico completo según guía EPIS-AG-PF-001
├── informe_final.docx          # Documento oficial en formato Microsoft Word
├── informe_final.pdf           # Documento oficial en formato PDF
├── requirements.txt            # Especificación de dependencias (Zero dependencias para el modelo)
├── .gitignore                  # Filtro de archivos para control de versiones
└── README.md                   # Documentación técnica del repositorio
```

---

## 🚀 5. Instalación y Ejecución

### Requisitos Previos:
* Python 3.8 o superior instalado.
* **Cero dependencias externas:** El modelo y el servidor corren directamente con la instalación estándar de Python.

### Paso 1: Clonar el Repositorio
```bash
git clone https://github.com/Luchi-Marita/prediccion-siniestros-cusco-transformer.git
cd predicusco-ai-transformer
```

### Paso 2: Iniciar el Servidor Web (Python Puro)
```bash
python servidor.py 8000
```

### Paso 3: Abrir la Aplicación en el Navegador
Acceder a: `http://localhost:8000/`

---

## 🌐 6. Endpoints de la API REST

* `GET /api/sectores`: Lista los nodos viales monitoreados en Cusco, coordenadas cartográficas y estadísticas históricas.
* `GET /api/estadisticas-cusco`: Retorna el consolidado oficial de 1,726 accidentes, 147 muertos y 1,414 heridos.
* `GET /api/metricas`: Ejecuta y retorna la comparativa formal entre Baseline y Transformer con matrices de confusión y curvas de pérdida.
* `POST /api/predecir`: Procesa una ventana temporal histórica y retorna la probabilidad de siniestro, clasificación de punto negro, conteo estimado y las matrices de atención del Transformer.

---

## ⚖️ 7. Consideraciones Éticas y Legales

* **Protección de Datos Personales (Ley N° 29733):** El sistema opera con métricas de flujo e indicadores meteorológicos agregados y completamente anonimizados, sin procesar placas vehiculares ni identificadores personales.
* **Mitigación de Sesgos (Criterio AG-C063):** Se analiza el subregistro en vías periféricas y rurales de la región Cusco (ej. Ccorca, Poroy) respecto a las arterias de alto patrullaje policial.
* **Alineamiento con los ODS:** Contribuye activamente al **ODS 3 (Salud y Bienestar - Meta 3.6)** y al **ODS 11 (Ciudades y Comunidades Sostenibles - Meta 11.2)**.

