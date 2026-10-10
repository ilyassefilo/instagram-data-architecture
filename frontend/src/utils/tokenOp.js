export function storeToken(token) {
  if (!token) return false;
  window.localStorage.setItem("token", token);
  return true;
}
export function getToken() {
  return window.localStorage.getItem("token");
}
export function decodeToken() {
  let paylod = getToken().split(".")[1];
  let user = JSON.parse(atob(paylod));
  return user;
}

export function deleteToken() {
  return window.localStorage.removeItem("token");
}