from decimal import Decimal

from django.core.management.base import BaseCommand

from restaurante.infrastructure.models.categoria_plato_model import (
    CategoriaPlatoModel,
)
from restaurante.infrastructure.models.mesa_model import MesaModel
from restaurante.infrastructure.models.plato_model import PlatoModel


class Command(BaseCommand):
    help = "Crea mesas, categorías y platos de demostración en la base negocio."

    database = "negocio"

    def handle(self, *args, **options):
        capacidades_mesas = (2, 4, 6, 8)
        cantidad_mesas = MesaModel.objects.using(self.database).count()
        for capacidad in capacidades_mesas[cantidad_mesas:]:
            MesaModel.objects.using(self.database).create(
                capacidad=capacidad,
                activa=True,
            )

        categorias = {}
        for nombre in ("Entradas", "Fondos", "Postres"):
            categoria, _ = CategoriaPlatoModel.objects.using(
                self.database
            ).get_or_create(nombre=nombre)
            categorias[nombre] = categoria.id_categoria

        platos = (
            ("ENT-01", "Empanadas de pino", "Entradas", "4500.00"),
            ("ENT-02", "Ceviche mixto", "Entradas", "8500.00"),
            ("FON-01", "Lomo a lo pobre", "Fondos", "12900.00"),
            ("FON-02", "Pastel de choclo", "Fondos", "10500.00"),
            ("POS-01", "Leche asada", "Postres", "4000.00"),
            ("POS-02", "Mote con huesillo", "Postres", "3500.00"),
        )
        for codigo, nombre, nombre_categoria, precio in platos:
            PlatoModel.objects.using(self.database).get_or_create(
                codigo=codigo,
                defaults={
                    "nombre": nombre,
                    "categoria_id": categorias[nombre_categoria],
                    "precio": Decimal(precio),
                    "disponible": True,
                },
            )

        self.stdout.write(
            self.style.SUCCESS(
                "Datos de demostración verificados en la base negocio."
            )
        )
