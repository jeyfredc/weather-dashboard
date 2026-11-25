from django.urls import path

from weather.views import DashboardDataView, HealthView, WeatherExportView, WeatherListView

urlpatterns = [
    path("health/", HealthView.as_view(), name="health"),
    path("weather/", WeatherListView.as_view(), name="weather-list"),
    path("weather/export/", WeatherExportView.as_view(), name="weather-export"),
    path("dashboard-data/", DashboardDataView.as_view(), name="dashboard-data"),
]
