
// TODO : I MIGHT ADD A SPECIAL ROLE HANDELING
const rbac = allowedRoles => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Unauthorized access' });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Access denied' });
    }

    next();
  };
};

export default rbac ;