# Funnel Prospección Upselling · Tablero de Calidad de Captura

Tablero web interactivo para monitorear la calidad de captura (tipificación, matrícula y etiquetas) y métricas generales de atención en **Matriz Calixta** y **Matriz Atom**.

## Estructura del proyecto

```text
medios_escritos_gestion_escolar/
├── .gitignore
├── README.md
├── requirements.txt
├── index.html                  # Punto de entrada del tablero web (incluye la pantalla de login)
├── crear_usuario.html          # Herramienta para generar usuarios nuevos desde el navegador
├── src/                        # Código fuente (Python + Frontend)
│   ├── update_data.py          # Script ETL para procesar CSV hacia assets/*.js
│   ├── update_historico.py     # ETL del histórico del año (assets/hist/*.js)
│   ├── app.js                  # Lógica de filtros, tablas, gráficas, exportación Excel y login
│   ├── auth.js                 # Verificación de contraseñas (SHA-256) y bloqueo por intentos
│   ├── usuarios.js             # Lista de usuarios (contraseñas guardadas como hash con sal)
│   ├── crear_usuario.py        # Crear, listar, eliminar usuarios y cambiar contraseñas
│   └── styles.css              # Estilos visuales del tablero y del login
├── assets/                     # Datos procesados que consume el navegador
│   ├── data.js
│   ├── data_atom.js
│   ├── orig_calixta.js
│   ├── orig_atom.js
│   ├── hist/                   # Histórico del año: un archivo por matriz y mes
│   └── raw/                    # Archivos CSV crudos descargados (ignorados en Git)
│       ├── Funnel Prospección Upselling <Mes> <Año> - Matriz Calixta.csv
│       └── Funnel Prospección Upselling <Mes> <Año> - Matriz Atom.csv
└── tests/                      # Pruebas automatizadas
    └── test_update_data.py
```

## Cómo visualizar el tablero

1. Abre `index.html` directamente en tu navegador (o sírvelo localmente con `python -m http.server 8000` y entra a `http://localhost:8000`).
2. Usa los botones superiores (**Matriz Calixta** / **Matriz Atom**) y las pestañas (**Calidad de captura** / **Análisis general**) para explorar los datos.

## Acceso y usuarios

- Para entrar al tablero se escribe solo el **usuario**. La **contraseña** se pide al hacer clic en **Análisis general**. Cada supervisor ve únicamente sus propios chats (en Calixta y Atom, según le correspondan). El usuario `admin` ve toda la información.
- Las contraseñas **ya no están en texto plano**: `src/usuarios.js` guarda una sal y un hash SHA-256. Las contraseñas que ya usaban los supervisores siguen siendo las mismas.
- Tras 5 contraseñas incorrectas se bloquea el intento 30 segundos. La sesión (y la contraseña ya validada) dura mientras la pestaña esté abierta; **Cerrar sesión** la termina.

### Crear un usuario nuevo

**Opción A: desde el navegador.** Abre `crear_usuario.html`, llena el formulario (el supervisor se elige de una lista tomada de los datos) y pega la línea que genera en `src/usuarios.js`, antes de `// <<< USUARIOS`.

**Opción B: desde la terminal.**

```bash
python src/crear_usuario.py crear                      # pregunta todo paso a paso
python src/crear_usuario.py crear -u ana -n "Ana Pérez Ruiz" -s "PEREZ RUIZ ANA"
python src/crear_usuario.py crear -u direccion -n "Dirección" --admin   # acceso total
python src/crear_usuario.py clave -u ana               # cambiar contraseña
python src/crear_usuario.py eliminar -u ana
python src/crear_usuario.py listar
```

El nombre del supervisor (`--sup`) debe coincidir exactamente con el de los datos. Una coordinadora que debe ver a varios supervisores se da de alta con `-s "NOMBRE 1,NOMBRE 2,..."` (separados por coma); en `src/usuarios.js` su campo `sup` queda como lista. Después de crear o cambiar usuarios, sube `src/usuarios.js` a tu página.

> Nota: es un tablero estático, así que el filtrado ocurre en el navegador. Los hashes evitan que las contraseñas se lean a simple vista, y el login evita que la vista muestre datos ajenos, pero no protegen los archivos `assets/*.js`, que pueden consultarse directamente. Para una protección real se necesita un servidor.

## Cómo actualizar los datos

1. Instala las dependencias (si aún no las tienes):
   ```bash
   pip install -r requirements.txt
   ```
2. Coloca las nuevas descargas CSV dentro de `assets/raw/`. El mes se toma de la fecha actual (p. ej. `... Diciembre 2026 - Matriz Atom.csv`); si no hay un archivo con ese nombre, se usa el CSV más reciente de la carpeta con la palabra Calixta o Atom.
   Cada mes sube también los catálogos `Calixta_Atom_Agentes_<Mes>_<Año> - SSB.csv` y `... - Plantilla.csv` en `Backend_Calixta/` (si faltan, se usan los más recientes).
   El tablero detecta el mes por las fechas de los chats: título, semanas (la última llega al día 28/30/31 según el mes) y subtítulo se ajustan solos.
3. Ejecuta el script de actualización desde cualquier carpeta:
   ```bash
   python src/update_data.py
   ```
   Esto regenerará automáticamente `assets/data.js`, `assets/orig_calixta.js`, `assets/data_atom.js` y `assets/orig_atom.js`.

## Semanas de Interacciones por semana

Las semanas van de **lunes a domingo contando desde el día 1 del mes**: la primera semana empieza el día 1 (caiga en el día que caiga) y termina en el primer domingo; las demás van de lunes a domingo y la última termina el último día del mes. Ejemplo (diciembre 2026, el 1 cae en martes): 1–6, 7–13, 14–20, 21–27 y 28–31. Un mes puede tener 5 o 6 semanas. La función es `semanasDelMes(año, mes)` en `src/app.js`.

## Histórico del año

La pestaña **Histórico del año** (pide la misma contraseña que Análisis general) repite todo el Análisis general con los meses del año juntos, más el filtro **Mes**, una gráfica y una tabla **Por mes**, y la tabla de semanas de cada mes. Exporta el análisis y el dataset original (solo de los meses visibles) a Excel.

**Resumen del año:** al inicio del Histórico hay indicadores anuales (chats, ventas y conversión, promedio por mes, mejor mes, variación contra el mes anterior, día con más chats, agentes, 1.ª respuesta), la gráfica general de todas las interacciones del año por día (con promedio móvil de 7 días y ventas) y gráficas por mes (chats y % de venta, calidad de captura, 1.ª respuesta, chats por supervisor, mezcla de resultados), por día de la semana, por hora, top 10 de agentes por ventas y un mapa de calor día × hora. Todo respeta los filtros y el alcance de cada usuario. El Excel agrega las hojas *Por fecha*, *Por día de la semana* y *Por hora*.

**Quién ve qué:** igual que en el resto del tablero. Cada supervisor ve solo sus chats, las coordinadoras ven los de sus supervisores y `admin` ve todo (incluidos chats sin supervisor). El acceso a cada matriz depende de tener chats en el mes actual **o** en el histórico (`HIST_SUPS` en `assets/hist/index.js`). Los nombres de supervisor del histórico se igualan a los de `src/usuarios.js` aunque vengan con las palabras en otro orden (p. ej. `ARACELI VAZQUEZ DELGADO`).

Para generar o actualizar los datos:

```bash
# 1. Pon los CSV mensuales (Calixta y Atom) en assets/raw_historico/
python src/update_historico.py                       # o: --origen /otra/carpeta
```

El mes de cada archivo se detecta por las fechas de los chats. Genera `assets/hist/<matriz>_<AAAA-MM>.js` (datos), `assets/hist/orig_<matriz>_<AAAA-MM>.js` (dataset original, solo se descarga al exportar) y `assets/hist/index.js`.

> Los `chat_id` de Calixta **no son únicos entre meses** (el mismo número puede ser otro chat), por eso el histórico no deduplica por ese campo.

## Ejecutar pruebas

```bash
python -m unittest discover -s tests -v
```
