-- E4: throwaway copy of the §5 tables, in schema e4 (not exposed through the Data API).
CREATE TABLE data_versions (
    id            SERIAL PRIMARY KEY,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    sources       JSONB NOT NULL,   
    is_current    BOOLEAN NOT NULL DEFAULT false
);
CREATE TABLE output_areas (
    oa_code       VARCHAR(9) PRIMARY KEY,
    lsoa_code     VARCHAR(9) NOT NULL,
    msoa_code     VARCHAR(9) NOT NULL,
    lad_code      VARCHAR(9) NOT NULL,
    region_code   VARCHAR(9) NOT NULL,   
    geom          GEOMETRY(MultiPolygon, 4326) NOT NULL,
    pop_centroid  GEOMETRY(Point, 4326) NOT NULL,
    population    INTEGER
);
CREATE INDEX ON output_areas USING GIST (geom);
CREATE INDEX ON output_areas (lsoa_code);
CREATE TABLE oa_metrics (
    oa_code              VARCHAR(9) REFERENCES output_areas(oa_code),
    data_version_id      INTEGER REFERENCES data_versions(id),
    schools_pct          REAL,
    safety_pct           REAL,   
    transport_pct        REAL,
    amenities_pct        REAL,
    greenspace_pct       REAL,
    deprivation_pct      REAL,   
    schools_pct_region     REAL,
    safety_pct_region      REAL,
    transport_pct_region   REAL,
    amenities_pct_region   REAL,
    greenspace_pct_region  REAL,
    deprivation_pct_region REAL,
    crime_count_24m      INTEGER,   
    crime_level          VARCHAR(4),
    overall_score        REAL,   
    grade                CHAR(1),
    flood_zone           SMALLINT,  
    surface_water_risk   SMALLINT,  
    in_conservation_area BOOLEAN,
    nearest_station_m    INTEGER,
    median_price         JSONB,  
                                 
                                 
    demographics         JSONB,  
    tags                 TEXT[] NOT NULL DEFAULT '{}',
    PRIMARY KEY (oa_code, data_version_id)
);
CREATE TABLE streets (
    id            SERIAL PRIMARY KEY,
    os_road_id    VARCHAR(40),
    name          VARCHAR(255) NOT NULL,
    town          VARCHAR(100),
    slug          VARCHAR(255) UNIQUE NOT NULL,
    geom          GEOMETRY(MultiLineString, 4326) NOT NULL,
    centroid      GEOMETRY(Point, 4326) NOT NULL
);
CREATE INDEX ON streets USING GIST (geom);
CREATE INDEX ON streets USING GIST (centroid);
CREATE TABLE street_output_areas (
    street_id     INTEGER REFERENCES streets(id) ON DELETE CASCADE,
    oa_code       VARCHAR(9) REFERENCES output_areas(oa_code),
    length_share  REAL NOT NULL,   
    PRIMARY KEY (street_id, oa_code)
);
CREATE TABLE property_sales (
    transaction_id  UUID PRIMARY KEY,
    price           INTEGER NOT NULL,
    transfer_date   DATE NOT NULL,
    postcode        VARCHAR(8),
    property_type   CHAR(1),    
    new_build       BOOLEAN,
    tenure          CHAR(1),    
    paon            VARCHAR(100),
    saon            VARCHAR(100),
    street          VARCHAR(255),
    oa_code         VARCHAR(9),
    geom            GEOMETRY(Point, 4326)  
);
CREATE INDEX ON property_sales USING GIST (geom);
CREATE INDEX ON property_sales (postcode, paon, saon);
CREATE INDEX ON property_sales (transfer_date);
CREATE TABLE crime_oa_month (
    oa_code       VARCHAR(9) REFERENCES output_areas(oa_code),
    month         DATE NOT NULL,         
    category      VARCHAR(60) NOT NULL,
    count         INTEGER NOT NULL,
    PRIMARY KEY (oa_code, month, category)
);
