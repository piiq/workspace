import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from api.auth_helpers import check_openbb, create_jwt
from api.schemas import ExternalUserLogin


def test_excel_login_source_is_rejected():
    with pytest.raises(ValidationError) as error:
        ExternalUserLogin.model_validate({"email": "user@example.com", "source": "excel"})

    assert error.value.errors()[0]["loc"] == ("source",)
    assert error.value.errors()[0]["type"] == "literal_error"


def test_workspace_login_source_is_supported():
    login = ExternalUserLogin(email="user@example.com", source="pro")

    assert login.source == "pro"


def test_excel_service_token_is_rejected():
    token = create_jwt({"sub": "excel"})

    with pytest.raises(HTTPException) as error:
        check_openbb(token)

    assert error.value.status_code == 401


def test_workspace_service_token_is_supported():
    token = create_jwt({"sub": "pro"})

    assert check_openbb(token) is None
