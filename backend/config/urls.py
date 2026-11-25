from django.urls import include, path

urlpatterns = [
    path("api/", include("weather.urls")),
    path("api/agent/", include("agent.urls")),
]
