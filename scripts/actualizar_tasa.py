#!/usr/bin/env python3
"""Consulta la tasa del USD en la API de elTOQUE y la guarda en tasa.json.

Necesita el secreto ELTOQUE_API_TOKEN. Si no existe todavía, termina sin
error y deja tasa.json como está. Si la respuesta no es válida, también
conserva la última tasa guardada.
"""
import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

URL = os.environ.get("ELTOQUE_URL", "https://tasas.eltoque.com/v1/trmi")
ARCHIVO = Path(__file__).resolve().parent.parent / "tasa.json"
MIN_VALIDO, MAX_VALIDO = 50, 10000
MAX_CAMBIO = 0.25  # no aceptar saltos de más del 25 % respecto a la tasa anterior


def salir_sin_cambios(mensaje, codigo=0):
    print(mensaje)
    sys.exit(codigo)


def leer_actual():
    try:
        return json.loads(ARCHIVO.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {"usd_cup": None, "fuente": "elTOQUE", "actualizado": None}


def consultar(token):
    req = urllib.request.Request(
        URL,
        headers={
            "Authorization": "Bearer " + token,
            "Accept": "application/json",
            "User-Agent": "AutoArte-tasa/1.0",
        },
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def extraer_usd(datos):
    tasas = datos.get("tasas", datos) if isinstance(datos, dict) else {}
    valor = tasas.get("USD") if isinstance(tasas, dict) else None
    if isinstance(valor, dict):  # por si la API devolviera un objeto
        valor = valor.get("rate") or valor.get("value")
    return valor


def main():
    token = os.environ.get("ELTOQUE_API_TOKEN", "").strip()
    if not token:
        salir_sin_cambios("Aviso: todavía no hay ELTOQUE_API_TOKEN en los Secrets. No se actualiza nada.")

    try:
        datos = consultar(token)
    except urllib.error.HTTPError as e:
        salir_sin_cambios("Error de elTOQUE (HTTP %s). Se conserva la última tasa." % e.code, 1)
    except (urllib.error.URLError, TimeoutError, ValueError) as e:
        salir_sin_cambios("No se pudo consultar elTOQUE (%s). Se conserva la última tasa." % type(e).__name__, 1)

    valor = extraer_usd(datos)
    if isinstance(valor, bool) or not isinstance(valor, (int, float)):
        claves = list(datos.keys()) if isinstance(datos, dict) else type(datos).__name__
        salir_sin_cambios("No encontré la tasa USD en la respuesta (claves: %s). Se conserva la última tasa." % claves, 1)
    if not (MIN_VALIDO <= valor <= MAX_VALIDO):
        salir_sin_cambios("Tasa fuera de rango (%s). Se conserva la última tasa." % valor, 1)

    actual = leer_actual()
    anterior = actual.get("usd_cup")
    if isinstance(anterior, (int, float)) and anterior > 0:
        if abs(valor - anterior) / anterior > MAX_CAMBIO:
            salir_sin_cambios("Cambio demasiado brusco (%s -> %s). Se conserva la última tasa." % (anterior, valor), 1)

    nuevo = dict(actual)  # conserva tasa_base y cualquier otro dato
    nuevo.update({
        "usd_cup": round(float(valor), 2),
        "fuente": "elTOQUE",
        "actualizado": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    })
    ARCHIVO.write_text(json.dumps(nuevo, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print("Tasa guardada: 1 USD = %s CUP" % nuevo["usd_cup"])


if __name__ == "__main__":
    main()
