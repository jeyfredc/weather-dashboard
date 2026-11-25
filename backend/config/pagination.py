from rest_framework.pagination import PageNumberPagination


class StandardPagination(PageNumberPagination):
    """Paginación por número de página; el cliente puede pedir hasta 100 filas con `page_size`."""

    page_size = 10
    page_size_query_param = "page_size"
    max_page_size = 100
