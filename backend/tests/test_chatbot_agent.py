from app.agents.chatbot_agent import ChatbotAgent


def test_local_fallback_answers_common_helper_questions():
    cases = {
        "How do I get started?": "A good first run",
        "What can RecruiMate do for me?": "candidate-side AI career coach",
        "Can I use it offline?": "starts in heuristic mode",
        "How does compatibility scoring work?": "40%",
        "Can you contact employers for me?": "does not submit applications",
    }
    for question, expected in cases.items():
        reply = ChatbotAgent._local_fallback(question)
        assert expected.lower() in reply.content.lower()

