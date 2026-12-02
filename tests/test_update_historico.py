import sys
import unittest
from pathlib import Path

import pandas as pd

ROOT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT_DIR / "src"))

from update_data import construir_filas_atom, min_a_seg, _arreglar_mojibake  # noqa: E402
from update_historico import mes_por_datos, mes_por_nombre, matriz_de, crear_normalizador, nombres_de_usuarios  # noqa: E402


class TestHistorico(unittest.TestCase):
    def test_mes_por_datos_usa_el_mes_dominante(self):
        self.assertEqual(mes_por_datos(["01/02/2026 10:00", "3/2/2026", "30/01/2026"]), (2026, 2))
        self.assertIsNone(mes_por_datos([]))

    def test_mes_por_nombre(self):
        self.assertEqual(mes_por_nombre("Funnel_Febrero_2026_-_Matriz_Calixta_Enero_2026.csv"), (2026, 2))
        self.assertIsNone(mes_por_nombre("algo.csv"))

    def test_matriz_de(self):
        self.assertEqual(matriz_de("x - Matriz Calixta.csv"), "calixta")
        self.assertEqual(matriz_de("x - Matriz Atom.csv"), "atom")

    def test_normaliza_nombre_de_supervisor(self):
        f = crear_normalizador(["VAZQUEZ DELGADO ARACELI", "MORA BALDERAS JUAN ROBERTO"])
        self.assertEqual(f("ARACELI VAZQUEZ DELGADO"), "VAZQUEZ DELGADO ARACELI")
        self.assertEqual(f("Sin supervisor"), "Sin supervisor")
        self.assertIn("VAZQUEZ DELGADO ARACELI", nombres_de_usuarios())

    def test_min_a_seg_con_miles(self):
        self.assertEqual(min_a_seg("4,259.52 Min"), round(4259.52 * 60))

    def test_mojibake(self):
        self.assertEqual(_arreglar_mojibake("CategorÃ\xada de atencion"), "Categoría de atencion")
        self.assertEqual(_arreglar_mojibake("Hola"), "Hola")

    def test_atom_matricula_vacio_y_columnas_faltantes(self):
        df = pd.DataFrame([{
            "URL": "https://app.atomchat.io/conversations/abc", "supervisor": "Ana", "Agente": "Luis",
            "Canal": "WA", "Ultimo estado": "cerrado", "Dia": "7", "Grupo": "Upselling",
            "Tipificacion": "Interesado", "matricula": "Vacio", "Fecha de inicio": "7/7/2026",
            "Nombre del cliente": "Eva", "Es venta": "No", "Tiempo de primer respuesta": "1 Min",
            "Tiempo de atencion": "2 Min", "Primer mensaje": "Hola",
        }])
        fila = construir_filas_atom(df)[0]
        self.assertEqual(fila[7], 1)  # sin matrícula
        self.assertEqual(fila[10], "7/7/2026")


if __name__ == "__main__":
    unittest.main()
