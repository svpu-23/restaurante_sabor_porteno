import math
from rest_framework.exceptions import ValidationError


def paginar_resultados(items: list, request):
    """Pagina resultados cuando se reciben ?page= o ?page_size=.

    Si no se envían parámetros de paginación, retorna la lista completa.
    """
    page_param = request.query_params.get("page")
    page_size_param = request.query_params.get("page_size")

    if page_param is None and page_size_param is None:
        return items

    try:
        page = int(page_param) if page_param is not None else 1
        if page < 1:
            raise ValueError
    except ValueError as exc:
        raise ValidationError(
            {"page": "Debe ser un número entero mayor o igual a 1."}
        ) from exc

    try:
        page_size = int(page_size_param) if page_size_param is not None else 10
        if page_size < 1 or page_size > 100:
            raise ValueError
    except ValueError as exc:
        raise ValidationError(
            {"page_size": "Debe ser un número entero entre 1 y 100."}
        ) from exc

    total = len(items)
    total_pages = math.ceil(total / page_size) if total > 0 else 1
    inicio = (page - 1) * page_size
    fin = inicio + page_size

    return {
        "count": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
        "next": page + 1 if page < total_pages else None,
        "previous": page - 1 if page > 1 else None,
        "results": items[inicio:fin],
    }