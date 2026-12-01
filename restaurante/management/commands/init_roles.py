import os
import secrets

from django.contrib.auth.models import Group, User
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Crea los grupos y usuarios iniciales del restaurante."

    def handle(self, *args, **options):
        admin_group, _ = Group.objects.get_or_create(name="Administrador")
        garzon_group, _ = Group.objects.get_or_create(name="Garzon")

        admin_user, created_admin = User.objects.get_or_create(
            username="admin_porteno",
            defaults={
                "email": "admin@saborporteno.cl",
                "is_staff": True,
                "is_superuser": True,
            },
        )
        if created_admin:
            admin_password = os.getenv("INIT_ADMIN_PASSWORD") or secrets.token_urlsafe(18)
            admin_user.set_password(admin_password)
            admin_user.save()
            self.stdout.write(f"Contraseña inicial de admin_porteno: {admin_password}")
        admin_user.groups.add(admin_group)

        garzon_user, created_garzon = User.objects.get_or_create(
            username="garzon1",
            defaults={"email": "garzon1@saborporteno.cl"},
        )
        if created_garzon:
            garzon_password = os.getenv("INIT_GARZON_PASSWORD") or secrets.token_urlsafe(18)
            garzon_user.set_password(garzon_password)
            garzon_user.save()
            self.stdout.write(f"Contraseña inicial de garzon1: {garzon_password}")
        garzon_user.groups.add(garzon_group)

        self.stdout.write(
            self.style.SUCCESS(
                "Grupos (Administrador, Garzon) y usuarios creados correctamente."
            )
        )
