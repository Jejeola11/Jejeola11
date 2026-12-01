module.exports = function redirectMayaClass(_req, res) {
  res.statusCode = 308;
  res.setHeader('Location', '/atelier-v2/maya-day-1.html');
  res.end();
};
