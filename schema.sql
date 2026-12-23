CREATE DATABASE IF NOT EXISTS bookcab;
USE bookcab;
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(60) NOT NULL,
  email VARCHAR(100) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  role ENUM('rider','admin') NOT NULL DEFAULT 'rider'
);
CREATE TABLE IF NOT EXISTS drivers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(60) NOT NULL,
  plate VARCHAR(20) NOT NULL UNIQUE,
  type ENUM('mini','sedan','suv') NOT NULL,
  available BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE TABLE IF NOT EXISTS rides (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  driver_id INT NOT NULL,
  pickup VARCHAR(40) NOT NULL,
  dropoff VARCHAR(40) NOT NULL,
  km DECIMAL(5,1) NOT NULL,
  fare INT NOT NULL,
  status ENUM('booked','completed','cancelled') NOT NULL DEFAULT 'booked',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (driver_id) REFERENCES drivers(id)
);
INSERT IGNORE INTO drivers (name, plate, type) VALUES
 ('Ravi Kumar','DEMO-1001','mini'),('Sana Ali','DEMO-1002','mini'),
 ('Amit Singh','DEMO-2001','sedan'),('Priya Das','DEMO-2002','sedan'),
 ('Imran Khan','DEMO-3001','suv');
