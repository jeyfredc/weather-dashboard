from django.urls import path

from agent.views import ConversationListView, ConversationMessagesView

urlpatterns = [
    path("conversations/", ConversationListView.as_view(), name="agent-conversations"),
    path(
        "conversations/<int:pk>/messages/",
        ConversationMessagesView.as_view(),
        name="agent-messages",
    ),
]
