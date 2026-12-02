from datetime import datetime
import html
import io
import os
from pathlib import Path
import re
import time
import uuid
import zipfile
import numpy as np
import pandas as pd
import requests
from pandas.errors import EmptyDataError

# ==========================================
# 1. CONFIGURACIÓN Y CREDENCIALES
# ==========================================
USUARIO = os.getenv("CALIXTA_USER", "Alexis-Garcia")
PASSWORD = os.getenv("CALIXTA_PASS", "Alexis-Garcia123")
BASE_URL = "https://utelvars.calixtachat.com"

BASE_REPO = Path(__file__).resolve().parent.parent.parent
RUTA_BASE = BASE_REPO / "Backend_Calixta"
RUTA_DESTINO = BASE_REPO / "assets" / "raw"

MESES_ES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto",
            "Septiembre", "Octubre", "Noviembre", "Diciembre"]
_HOY = datetime.now()
MES_ACTUAL = f"{MESES_ES[_HOY.month - 1]} {_HOY.year}"


def _catalogo(sufijo):
    """Catálogo del mes actual (p. ej. '... Diciembre 2026 - SSB.csv'); si aún no lo subes, usa el más reciente."""
    exacto = RUTA_BASE / f"Calixta_Atom_Agentes_{MES_ACTUAL.replace(' ', '_')} - {sufijo}.csv"
    if exacto.exists():
        return exacto
    previos = sorted(RUTA_BASE.glob(f"*{sufijo}.csv"), key=lambda p: p.stat().st_mtime, reverse=True)
    return previos[0] if previos else exacto


ARCHIVO_SSB = _catalogo("SSB")
ARCHIVO_PLANTILLA = _catalogo("Plantilla")
NOMBRE_SALIDA = f"Funnel Prospección Upselling {MES_ACTUAL} - Matriz Calixta.csv"


def obtener_fechas_dia_presente():
    """Devuelve (primer_dia_mes_actual, hoy) en formato YYYY-MM-DD."""
    hoy = datetime.now()
    primer_dia_mes = hoy.replace(day=1)
    return primer_dia_mes.strftime("%Y-%m-%d"), hoy.strftime("%Y-%m-%d")


def iniciar_sesion():
    """Inicia sesión en Calixta y devuelve (session, csrf_token, gen_mensajes)."""
    session = requests.Session()
    session.headers.update({
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
            "(KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36"
        ),
        "Accept-Language": "es-MX,es;q=0.9,en;q=0.8",
        "Origin": BASE_URL,
    })

    resp_login_page = session.get(f"{BASE_URL}/login", timeout=30)
    match_token = re.search(
        r'name="_token"\s+value="([^"]+)"', resp_login_page.text
    ) or re.search(
        r'meta name="csrf-token" content="([^"]+)"', resp_login_page.text
    )
    csrf_login = match_token.group(1) if match_token else ""

    session.post(
        f"{BASE_URL}/login",
        data={
            "_token": csrf_login,
            "username": USUARIO,
            "email": USUARIO,
            "password": PASSWORD,
        },
        timeout=30,
    )

    resp_panel = session.get(f"{BASE_URL}/panel/reports", timeout=30)
    if "/login" in resp_panel.url:
        raise RuntimeError(
            "No se pudo iniciar sesión. Verifica tus credenciales."
        )

    match_csrf = re.search(
        r'meta name="csrf-token" content="([^"]+)"', resp_panel.text
    )
    csrf_token = match_csrf.group(1) if match_csrf else ""

    match_gen = re.search(
        r'value="([^"]+)"[^>]*>\s*Respaldos de mensajes', resp_panel.text
    )
    if not match_gen:
        match_gen = re.search(r'"(roz_messages[^"]*)"', resp_panel.text)
    gen_mensajes = match_gen.group(1) if match_gen else "roz_messages"

    return session, csrf_token, gen_mensajes


def zip_bytes_a_dataframe(contenido_bytes, dtype_map=None):
    """Lee un ZIP en memoria (o CSV directo), unifica CSVs sin repetir encabezados y devuelve un DataFrame."""
    if dtype_map is None:
        dtype_map = str

    buffer_zip = io.BytesIO(contenido_bytes)
    dataframes = []

    if zipfile.is_zipfile(buffer_zip):
        with zipfile.ZipFile(buffer_zip, "r") as zip_ref:
            nombres_csv = sorted(
                [n for n in zip_ref.namelist() if n.lower().endswith(".csv")]
            )
            for idx, nombre_csv in enumerate(nombres_csv):
                raw_csv = zip_ref.read(nombre_csv)
                if not raw_csv.strip():
                    print(
                        f"  - Parte {idx + 1}/{len(nombres_csv)} vacía (0 bytes), omitiendo..."
                    )
                    continue

                try:
                    df_parte = pd.read_csv(
                        io.BytesIO(raw_csv),
                        dtype=dtype_map,
                        encoding="utf-8-sig",
                    )
                except EmptyDataError:
                    print(
                        f"  - Parte {idx + 1}/{len(nombres_csv)} sin datos, omitiendo..."
                    )
                    continue

                if not df_parte.empty:
                    primera_col = df_parte.columns[0]
                    df_parte = df_parte[
                        df_parte[primera_col] != primera_col
                    ].copy()
                dataframes.append(df_parte)
                print(
                    f"  - Parte {idx + 1}/{len(nombres_csv)} cargada en memoria ({len(df_parte):,} filas)"
                )
    else:
        if contenido_bytes.strip():
            try:
                df_parte = pd.read_csv(
                    io.BytesIO(contenido_bytes),
                    dtype=dtype_map,
                    encoding="utf-8-sig",
                )
                dataframes.append(df_parte)
            except EmptyDataError:
                print("  - Archivo CSV sin datos, omitiendo...")

    if not dataframes:
        return pd.DataFrame()

    return pd.concat(dataframes, ignore_index=True)


def descargar_reporte_en_memoria(
    session, csrf_token, config, fecha_inicio, fecha_fin, dtype_map=None
):
    """Solicita, espera y descarga un reporte de Calixta directamente a un DataFrame en memoria."""
    prefijo = config["prefijo_archivo"]
    generator = config["generator"]
    print(f"\n--- Descargando en memoria: {prefijo} ({generator}) ---")

    headers_api = {
        "Accept": "application/json, text/javascript, */*; q=0.01",
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        "Referer": f"{BASE_URL}/panel/reports",
        "X-CSRF-TOKEN": csrf_token,
        "X-Requested-With": "XMLHttpRequest",
        "X-App-Version": "2.0.207",
    }

    report_uuid = str(uuid.uuid4())
    payload = {
        "generator": generator,
        "channel_id": "",
        "date_from": fecha_inicio,
        "date_from__time": "00:00",
        "date_to": fecha_fin,
        "date_to__time": "23:59",
        "format": "csv",
        "uuid": report_uuid,
    }
    payload.update(config.get("extra_params", {}))

    resp = session.post(
        f"{BASE_URL}/api/v1/reports",
        headers=headers_api,
        data=payload,
        timeout=60,
    )
    resp.raise_for_status()
    report_uuid = resp.json().get("uuid", report_uuid)
    print(f"Encolado (UUID: {report_uuid}). Esperando generación...")

    url_s3 = None
    patron_s3 = re.compile(
        rf'(https://auronixchat-production-reports\.s3[^\s"\'<>]+{re.escape(report_uuid)}\.zip[^\s"\'<>]*)'
    )

    for _ in range(1, 61):
        time.sleep(3)
        resp_lista = session.get(f"{BASE_URL}/panel/reports", timeout=30)
        html_limpio = html.unescape(resp_lista.text).replace("\\/", "/")
        match_url = patron_s3.search(html_limpio)
        if match_url:
            url_s3 = match_url.group(1)
            break

    if not url_s3:
        raise TimeoutError(f"El reporte {prefijo} tardó más de 3 minutos.")

    print("Descargando desde S3 a memoria...")
    archivo_resp = requests.get(url_s3, timeout=180)
    archivo_resp.raise_for_status()

    return zip_bytes_a_dataframe(archivo_resp.content, dtype_map=dtype_map)


def procesar_primer_mensaje_en_memoria(df_respaldo):
    """Equivalente a Calixta_Clean_Data_1 sin guardar CSV intermedio."""
    columnas_primer = [
        "Canal",
        "Chat",
        "Contacto",
        "Fecha",
        "Mensaje",
        "Tipo",
        "Formato",
        "Autor",
        "CHAT_ID",
        "CONTACT_ID",
        "UUID",
        "",
        " ",
        "Dia",
        "Primer Mensaje",
        "Primer Mensaje V2",
    ]

    if df_respaldo.empty:
        return pd.DataFrame(columns=columnas_primer)

    df = df_respaldo.copy()
    if "CHAT_ID" in df.columns:
        df = df[df["CHAT_ID"] != "CHAT_ID"].copy()

    df_primer = df.drop_duplicates(subset=["CHAT_ID"], keep="first").copy()
    df_primer[""] = ""
    df_primer[" "] = ""

    fechas = pd.to_datetime(
        df_primer["Fecha"], format="%d/%m/%Y %H:%M:%S", errors="coerce"
    )
    df_primer["Dia"] = fechas.dt.day.astype("Int64").astype(str)
    df_primer.loc[df_primer["Dia"] == "<NA>", "Dia"] = ""

    df_primer["Primer Mensaje"] = 1
    df_primer["Primer Mensaje V2"] = df_primer["Mensaje"]

    return df_primer[columnas_primer].copy()


def construir_matriz_final(df_detalle, df_primer, df_ssb, df_plantilla):
    """Equivalente a Calixta_Clean_Data_2 con 'No Encontrado' en cruces sin coincidencia."""
    df_detalle = df_detalle.copy()
    df_primer = df_primer.copy()

    if "chat_id" in df_detalle.columns:
        df_detalle = df_detalle[df_detalle["chat_id"] != "chat_id"].copy()
    if "CHAT_ID" in df_primer.columns:
        df_primer = df_primer[df_primer["CHAT_ID"] != "CHAT_ID"].copy()

    for col in ["ID Externo", "Resultado", "Etiquetas"]:
        df_detalle[col] = df_detalle[col].fillna("").str.strip()
        df_detalle.loc[df_detalle[col] == "", col] = "Vacio"

    df_detalle["10 digitos"] = (
        df_detalle["Teléfono"].fillna("").str.strip().str[-10:]
    )

    fechas_inicio = pd.to_datetime(
        df_detalle["Fecha de inicio"],
        format="%d/%m/%Y %H:%M:%S",
        errors="coerce",
    )
    df_detalle["Dia"] = fechas_inicio.dt.day.astype("Int64").astype(str)
    df_detalle.loc[df_detalle["Dia"] == "<NA>", "Dia"] = ""

    # Cruce 1: Venta contra SSB -> "No Encontrado" si no hay coincidencia
    matriculas_ssb = set(
        df_ssb["MATRICULA"].dropna().str.strip().str.lstrip("0")
    ) - {""}
    id_externo_limpio = df_detalle["ID Externo"].str.strip().str.lstrip("0")
    df_detalle["Venta"] = np.where(
        (df_detalle["ID Externo"] != "Vacio")
        & (id_externo_limpio.isin(matriculas_ssb)),
        id_externo_limpio,
        "No Encontrado",
    )

    # Cruce 2: Nombre y Supervisor contra Plantilla -> "No Encontrado" si no hay coincidencia
    plantilla_unica = (
        df_plantilla[["USUARIOCALIXTA", "NOMBRE", "SUPERVISOR"]]
        .dropna(subset=["USUARIOCALIXTA"])
        .drop_duplicates(subset=["USUARIOCALIXTA"], keep="first")
        .rename(columns={"NOMBRE": "Nombre", "SUPERVISOR": "Supervisor"})
    )
    df_detalle["Agente_key"] = df_detalle["Agente"].fillna("").str.strip()
    plantilla_unica["USUARIOCALIXTA"] = plantilla_unica[
        "USUARIOCALIXTA"
    ].str.strip()

    df_merged = df_detalle.merge(
        plantilla_unica,
        left_on="Agente_key",
        right_on="USUARIOCALIXTA",
        how="left",
    )

    df_merged["Nombre"] = df_merged["Nombre"].fillna("").str.strip()
    df_merged.loc[df_merged["Nombre"] == "", "Nombre"] = "No Encontrado"

    df_merged["Supervisor"] = df_merged["Supervisor"].fillna("").str.strip()
    df_merged.loc[df_merged["Supervisor"] == "", "Supervisor"] = "No Encontrado"

    # Cruce 3: AREA
    df_merged["AREA"] = np.where(
        df_merged["Nombre"] != "No Encontrado",
        "UPSELLING",
        "GESTION ESCOLAR",
    )

    # Cruce 4: Primer mensaje_V2 por (chat_id + Dia) -> "No Encontrado" si no hay coincidencia
    df_primer["CHAT_ID_key"] = df_primer["CHAT_ID"].fillna("").str.strip()
    df_primer["Dia_key"] = df_primer["Dia"].fillna("").str.strip()

    primer_unico = df_primer[
        ["CHAT_ID_key", "Dia_key", "Primer Mensaje V2"]
    ].drop_duplicates(subset=["CHAT_ID_key", "Dia_key"], keep="first")

    df_merged["chat_id_key"] = df_merged["chat_id"].fillna("").str.strip()
    df_merged = df_merged.merge(
        primer_unico,
        left_on=["chat_id_key", "Dia"],
        right_on=["CHAT_ID_key", "Dia_key"],
        how="left",
    )

    df_merged["Primer Mensaje V2"] = (
        df_merged["Primer Mensaje V2"].fillna("").str.strip()
    )
    condicion_no_encontrado = (
        (df_merged["chat_id_key"] == "")
        | (df_merged["Dia"] == "")
        | (df_merged["Primer Mensaje V2"] == "")
    )
    df_merged.loc[condicion_no_encontrado, "Primer Mensaje V2"] = (
        "No Encontrado"
    )
    df_merged = df_merged.rename(
        columns={"Primer Mensaje V2": "Primer mensaje_V2"}
    )

    columnas_matriz = [
        "Canal",
        "Chat",
        "Teléfono",
        "10 digitos",
        "Venta",
        "Contacto",
        "ID Externo",
        "Estatus",
        "Bandeja",
        "Resultado",
        "Razón de cierre",
        "Agente",
        "Nombre",
        "Supervisor",
        "Propietario",
        "Fecha de inicio",
        "Dia",
        "Fecha de asignación",
        "Fecha de cierre",
        "Fecha de último mensaje",
        "Score",
        "Duración",
        "Tiempo asignado",
        "Tiempo de atención",
        "Primer respuesta",
        "Respuesta promedio",
        "Mensajes del contacto",
        "Mensajes del agente",
        "Mensajes del sistema",
        "Etiquetas",
        "Comentarios",
        "chat_id",
        "contact_id",
        "session",
        "Primer mensaje_V2",
        "AREA",
    ]

    return df_merged[columnas_matriz].copy()


def main():
    RUTA_DESTINO.mkdir(parents=True, exist_ok=True)
    f_ini, f_fin = obtener_fechas_dia_presente()
    print(
        f"Iniciando sesión (Rango a día presente: {f_ini} 00:00 -> {f_fin} 23:59)..."
    )

    sesion, token, gen_respaldo_mensajes = iniciar_sesion()

    config_detalle = {
        "prefijo_archivo": "detalle_chats",
        "generator": "roz_chats_stats",
        "extra_params": {
            "date_type": "created",
            "time_format": "1",
        },
    }
    config_respaldo = {
        "prefijo_archivo": "respaldo_mensajes",
        "generator": gen_respaldo_mensajes,
        "extra_params": {},
    }

    df_detalle = descargar_reporte_en_memoria(
        sesion, token, config_detalle, f_ini, f_fin, dtype_map=str
    )
    df_respaldo = descargar_reporte_en_memoria(
        sesion,
        token,
        config_respaldo,
        f_ini,
        f_fin,
        dtype_map={
            "Chat": str,
            "Autor": str,
            "CHAT_ID": str,
            "CONTACT_ID": str,
        },
    )

    print("\nProcesando primer mensaje en memoria...")
    df_primer = procesar_primer_mensaje_en_memoria(df_respaldo)

    print("Cargando catálogos de referencia (SSB y Plantilla)...")
    df_ssb = pd.read_csv(ARCHIVO_SSB, dtype=str)
    df_plantilla = pd.read_csv(ARCHIVO_PLANTILLA, dtype=str)

    print("Generando matriz final...")
    df_final = construir_matriz_final(df_detalle, df_primer, df_ssb, df_plantilla)

    ruta_salida = RUTA_DESTINO / NOMBRE_SALIDA
    df_final.to_csv(ruta_salida, index=False, encoding="utf-8-sig")

    print(f"\n¡Proceso terminado! Total de registros: {len(df_final):,}")
    print(
        f"Ventas encontradas: {(df_final['Venta'] != 'No Encontrado').sum():,} | "
        f"UPSELLING: {(df_final['AREA'] == 'UPSELLING').sum():,} | "
        f"GESTION ESCOLAR: {(df_final['AREA'] == 'GESTION ESCOLAR').sum():,}"
    )
    print(f"Único archivo guardado en: {ruta_salida}")


if __name__ == "__main__":
    main()
