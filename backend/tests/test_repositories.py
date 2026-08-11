from app.repositories import session_repo, user_repo


def test_session_repository_round_trip():
    session_repo.save_session("session-1", "Some academic text", 3, "apa")
    session_repo.save_result("session-1", {"claims": [], "citations": [], "warnings": []})

    assert session_repo.get_session_text("session-1") == "Some academic text"
    assert session_repo.get_session_citation_style("session-1") == "apa"
    assert session_repo.get_result("session-1")["claims"] == []
    assert session_repo.count_sessions() == 1
    assert session_repo.get_all_sessions()[0]["has_result"] == 1


def test_user_repository_create_update_and_verification_code():
    user_repo.createuser("user-1", "student", "student@example.com", "hashed")
    user_repo.updateuserprofile("user-1", "student2", "harvard", "female", "2000-01-02")
    user_repo.updateuserpassword("student@example.com", "new-hash")
    user_repo.saveverifycode("student@example.com", "123456", "2099-01-01 00:00:00")

    user = user_repo.getuserbyid("user-1")
    assert user["username"] == "student2"
    assert user["preferred_style"] == "harvard"
    assert user["hashedpassword"] == "new-hash"
    assert user_repo.getuserbyemail("student@example.com")["id"] == "user-1"
    assert user_repo.getverifycode("student@example.com")["code"] == "123456"
