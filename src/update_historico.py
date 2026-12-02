"""Genera los datos del apartado "Histórico del año".

Lee los CSV mensuales (Calixta y Atom) de una carpeta y crea, por matriz y por mes:

    assets/hist/<matriz>_<AAAA-MM>.js        filas ya procesadas (mismo formato que data.js)
    assets/hist/orig_<matriz>_<AAAA-MM>.js   dataset original (solo se descarga al exportarlo)
    assets/hist/index.js                     lista de meses disponibles

Uso:
    python src/update_historico.py                       # lee assets/raw_historico/
    python src/update_historico.py --origen /ruta/csv    # otra carpeta
"""
import argparse
import json
import re
import sys
from collections import Counter
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from update_data import (  # noqa: E402
    ASSETS_DIR,
    MESES_ES,
    construir_filas_atom,
    construir_filas_calixta,
    normalizar_atom,
)

BASE_DIR = Path(__file__).resolve().parent.parent
ORIGEN_DEFECTO = ASSETS_DIR / "raw_historico"
DESTINO = ASSETS_DIR / "hist"

_RE_FECHA = re.compile(r"(\d{1,2})/(\d{1,2})/(\d{4})")


def _sin_acentos(t):
    return (t.lower().replace("á", "a").replace("é", "e").replace("í", "i")
            .replace("ó", "o").replace("ú", "u"))


def mes_por_nombre(nombre_archivo):
    """('2026', 2) a partir del primer nombre de mes que aparezca en el archivo; None si no hay."""
    n = _sin_acentos(nombre_archivo)
    hallados = []
    for i, m in enumerate(MESES_ES):
        pos = n.find(m.lower())
        if pos >= 0:
            hallados.append((pos, i + 1))
    anio = re.search(r"(20\d{2})", n)
    if not hallados or not anio:
        return None
    return int(anio.group(1)), min(hallados)[1]


def mes_por_datos(fechas):
    """Mes (año, mes) más frecuente en una serie de fechas dd/mm/aaaa; None si no hay fechas."""
    c = Counter()
    for f in fechas:
        m = _RE_FECHA.search(str(f))
        if m:
            c[(int(m.group(3)), int(m.group(2)))] += 1
    return c.most_common(1)[0][0] if c else None


def matriz_de(nombre):
    n = nombre.lower()
    if "calixta" in n:
        return "calixta"
    if "atom" in n:
        return "atom"
    return None


def nombres_de_usuarios(ruta=None):
    """Nombres de supervisor tal como están dados de alta en src/usuarios.js (el campo `sup`)."""
    ruta = Path(ruta) if ruta else Path(__file__).resolve().parent / "usuarios.js"
    if not ruta.exists():
        return []
    texto = ruta.read_text(encoding="utf-8")
    nombres = set(re.findall(r'"([A-ZÁÉÍÓÚÑ]{2,}(?: [A-ZÁÉÍÓÚÑ]{2,})+)"', texto))
    nombres |= set(re.findall(r'sup:\s*"([^"]+)"', texto))
    return sorted(nombres)


def crear_normalizador(nombres):
    """Devuelve f(nombre) -> nombre de usuarios.js si es el mismo con las palabras en otro orden.

    Ej. 'ARACELI VAZQUEZ DELGADO' -> 'VAZQUEZ DELGADO ARACELI'. Así cada supervisor ve sus chats
    aunque Calixta/Atom lo hayan escrito distinto en algunos meses.
    """
    por_palabras = {frozenset(n.upper().split()): n for n in nombres}

    def f(nombre):
        return por_palabras.get(frozenset(str(nombre).upper().split()), nombre)
    return f


def escribir_js(ruta, prefijo, obj):
    ruta.parent.mkdir(parents=True, exist_ok=True)
    ruta.write_text(prefijo + json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + ";",
                    encoding="utf-8")


def procesar(origen=ORIGEN_DEFECTO, destino=DESTINO):
    origen, destino = Path(origen), Path(destino)
    csvs = sorted(origen.glob("*.csv"))
    if not csvs:
        raise SystemExit(f"No hay CSV en {origen}")

    # (matriz, 'AAAA-MM') -> (DataFrame crudo, nombre de archivo)
    por_mes = {}
    for ruta in csvs:
        matriz = matriz_de(ruta.name)
        if not matriz:
            print(f"  (se omite {ruta.name}: no dice Calixta ni Atom)")
            continue
        df = pd.read_csv(ruta, dtype=str)
        col_fecha = "Fecha de inicio"
        ym = mes_por_datos(df[col_fecha].dropna()) if col_fecha in df else None
        ym = ym or mes_por_nombre(ruta.name)
        if not ym:
            print(f"  (se omite {ruta.name}: no se pudo saber el mes)")
            continue
        clave = f"{ym[0]}-{ym[1]:02d}"
        if (matriz, clave) in por_mes:
            print(f"  AVISO: hay dos archivos de {matriz} para {clave}; se usa {ruta.name}")
        por_mes[(matriz, clave)] = (df, ruta.name)

    norm = crear_normalizador(nombres_de_usuarios())
    indice = {"calixta": [], "atom": []}
    supervisores = {"calixta": set(), "atom": set()}
    resumen = []
    for (matriz, clave) in sorted(por_mes, key=lambda k: (k[0], k[1])):
        df, nombre = por_mes[(matriz, clave)]
        if matriz == "calixta":
            filas = construir_filas_calixta(df)
            col_sup = "Supervisor"
            orig = df[df["chat_id"].notna() & (df["chat_id"].str.strip() != "")]
            # Enero/Febrero traen una columna sin nombre en lugar de "Primer mensaje_V2"
            orig = orig.rename(columns={c: "Primer mensaje_V2" for c in orig.columns
                                        if str(c).startswith("Unnamed") and "Primer mensaje_V2" not in orig.columns})
            orig = orig.fillna("")
        else:
            filas = construir_filas_atom(df)
            col_sup = "supervisor"
            dfn = normalizar_atom(df)
            orig = dfn[dfn["URL"].notna() & (dfn["URL"].str.strip() != "")].fillna("")
        # Los chat_id NO son únicos entre meses (el mismo ID puede ser otro chat), así que no se deduplica.
        unicas = filas
        for r in unicas:
            r[0] = norm(r[0])
        if col_sup in orig.columns:
            orig = orig.copy()
            orig[col_sup] = orig[col_sup].map(norm)
        escribir_js(destino / f"{matriz}_{clave}.js", f'HIST.{matriz}["{clave}"]=', unicas)
        escribir_js(destino / f"orig_{matriz}_{clave}.js", f'ORIGH.{matriz}["{clave}"]=',
                    {"h": list(orig.columns), "r": orig.values.tolist()})
        supervisores[matriz].update(r[0] for r in unicas)
        indice[matriz].append({"m": clave, "n": len(unicas), "orig": len(orig)})
        resumen.append(f"  {matriz:8s} {clave}  {len(unicas):6d} chats  <- {nombre}")

    anios = sorted({int(k.split("-")[0]) for m in indice.values() for k in (x["m"] for x in m)})
    # HIST_SUPS permite saber, al iniciar sesión, qué matrices tiene cada supervisor en el histórico
    escribir_js(destino / "index.js",
                "const HIST={calixta:{},atom:{}},ORIGH={calixta:{},atom:{}};const HIST_ANIO=%d;const HIST_SUPS=%s;const HIST_IDX="
                % (anios[-1] if anios else 0,
                   json.dumps({k: sorted(v) for k, v in supervisores.items()}, ensure_ascii=False, separators=(",", ":"))),
                indice)
    print("\n".join(resumen))
    return indice


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--origen", default=str(ORIGEN_DEFECTO), help="Carpeta con los CSV mensuales")
    a = ap.parse_args()
    ind = procesar(a.origen)
    print(f"Listo: {sum(x['n'] for x in ind['calixta'])} chats de Calixta y "
          f"{sum(x['n'] for x in ind['atom'])} chats de Atom en assets/hist/.")


if __name__ == "__main__":
    main()
