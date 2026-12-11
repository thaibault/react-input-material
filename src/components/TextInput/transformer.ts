// #!/usr/bin/env babel-node
// -*- coding: utf-8 -*-
/** @module transformer */
'use strict'
/* !
    region header
    [Project page](https://tsickert.com/react-material-input)

    Copyright Torben Sickert (info["~at~"]tsickert.com) 16.12.2012

    License
    -------

    This library written by Torben Sickert stands under a creative commons
    naming 4.0 international license.
    See https://creativecommons.org/licenses/by/4.0/deed.de
    endregion
*/
// region imports
import type {DefaultProperties, DataTransformation} from './type'

import {TextInput} from '.'
// endregion
/**
 * Converts infinite or invalid edge values into a human readable string.
 * @param value - Value to convert.
 * @returns Description of an edge value or "null" for regular values.
 */
const convertEdgeValueToString = (
    value: Date | number | string
): null | string => {
    if (value === Infinity)
        return 'Infinitely far in the future'

    if (value === -Infinity)
        return 'Infinitely early in the past'

    if (!isFinite(value as number))
        return ''

    return null
}
/*
    Matches native date time input representations ("YYYY-MM-DDTHH:MM" with
    optional seconds) which have to be completed to utc date time strings.
    NOTE: Completing arbitrary strings is not an option since the legacy date
    parser interprets any text suffixed with ".000Z" as a date in year 2000.
*/
/**
 * Converts a number representation of the current locale (with grouping and
 * decimal separators like "1,234.5" or "1.234,5") into a parseable one
 * ("1234.5").
 * @param value - Number representation to normalize.
 * @returns Normalized representation.
 */
export const normalizeNumberRepresentation = (value: string): string => {
    const parts: Array<Intl.NumberFormatPart> =
        new Intl.NumberFormat(TextInput.locales).formatToParts(1000.5)
    const group: string | undefined =
        parts.find(({type}): boolean => type === 'group')?.value
    const decimal: string =
        parts.find(({type}): boolean => type === 'decimal')?.value ?? '.'

    let result: string = value
    if (group)
        result = result.split(group).join('')
    // NOTE: Some locales group with (narrow) no-break spaces.
    result = result.replace(/\s/g, '')
    if (decimal !== '.')
        result = result.split(decimal).join('.')

    return result
}
const DATE_TIME_INPUT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/
/**
 * Parses a native date time input representation as UTC.
 * @param value - Date time input representation.
 * @returns Milliseconds since epoch or "NaN" if given value does not match.
 */
const parseDateTimeInputAsUTC = (value: string): number => {
    const match = DATE_TIME_INPUT_PATTERN.exec(value)

    return match ? Date.parse(`${value}${match[1] ? '' : ':00'}.000Z`) : NaN
}
/**
 * Converts given UTC seconds into an ISO string.
 * @param value - Seconds since epoch.
 * @returns ISO date time string.
 */
const utcSecondsToISOString = (value: number): string =>
    (new Date(Math.round(value * 1000))).toISOString()
/**
 * Converts date objects into seconds and keeps other representations.
 * @param value - Date, number or string representation.
 * @returns Number of seconds or given value.
 */
const normalizeDateRepresentation = (
    value: Date | number | string
): number | string => {
    if (value instanceof Date)
        return value.getTime() / 1000

    return value
}

export const TRANSFORMER: DataTransformation = {
    boolean: {
        parse: (value: boolean | number | string): boolean =>
            typeof value === 'boolean' ?
                value :
                new Map<number | string, boolean>([
                    ['false', false],
                    ['true', true],
                    [0, false],
                    [1, true]
                ]).get(value) ??
                    true,
        type: 'text'
    },
    currency: {
        format: {final: {
            options: {currency: 'USD'},
            transform: (
                value: number, {currency: {format}}: DataTransformation
            ): string => {
                const currency =
                    format?.final.options?.currency as null | string ?? 'USD'

                if (value === Infinity)
                    return `Infinity ${currency}`

                if (value === -Infinity)
                    return `- Infinity ${currency}`

                if (isNaN(value))
                    return 'unknown'

                return (new Intl.NumberFormat(
                    TextInput.locales,
                    {style: 'currency', ...format?.final.options ?? {}}
                )).format(value)
            }
        }},
        parse: (
            value: string,
            transformation: DataTransformation,
            configuration: DefaultProperties<number>
        ): number =>
            transformation.float.parse ?
                transformation.float.parse(
                    value, transformation, configuration
                ) :
                NaN,
        type: 'text'
    },

    datetime: {
        // Converts given utc date representation into iso date time string.
        format: {final: {transform: (
            value: Date | number | string,
            transformation: DataTransformation,
            configuration: DefaultProperties<number | string>
        ): string => {
            if (typeof value !== 'number') {
                if (!transformation.datetime.parse)
                    throw new Error(
                        'Missing datetime parse transformation configured. ' +
                        'Datetime formatting depends on it.'
                    )

                // NOTE: Assertion is needed to narrow down the variable type.
                const parsedValue = transformation.datetime.parse(
                    value,
                    {
                        ...transformation,
                        date: {...transformation.date, useISOString: false}
                    },
                    configuration
                ) as number
                value = parsedValue
            }

            const edgeValueDescription = convertEdgeValueToString(value)
            if (typeof edgeValueDescription === 'string')
                return edgeValueDescription

            const formattedValue = utcSecondsToISOString(value)
            /*
                NOTE: This is only needed since the browser input support does
                not expect to adapt more specific than seconds.
            */
            return formattedValue.substring(0, formattedValue.lastIndexOf('.'))
        }}},
        parse: (
            value: Date | number | string,
            {date: {useISOString}}: DataTransformation
        ): number | string => {
            value = normalizeDateRepresentation(value)

            if (typeof value === 'string') {
                let parsedDate = parseDateTimeInputAsUTC(value)
                const modifiedParsing = isNaN(parsedDate)
                if (modifiedParsing) {
                    parsedDate = Date.parse(value)
                    if (isNaN(parsedDate))
                        value = parseFloat(value)
                    else
                        value = parsedDate / 1000
                }
                if (!modifiedParsing)
                    value = parsedDate / 1000
            }

            if (isNaN(value as number))
                value = 0

            if (typeof value === 'number' && !isFinite(value))
                return value

            return useISOString ?
                utcSecondsToISOString(value as number) :
                value
        },
        type: 'datetime-local'
    },
    'datetime-local': {
        // Converts given utc date representation into iso date time string.
        format: {final: {transform: (
            value: number | string,
            transformation: DataTransformation,
            configuration: DefaultProperties<number | string>
        ): string => {
            if (typeof value !== 'number') {
                if (!transformation['datetime-local'].parse)
                    throw new Error(
                        'Missing datetime local parse transformation ' +
                        'configured. Datetime local formatting depends on.'
                    )

                // NOTE: Assertion is needed to narrow down the variable type.
                const parsedValue = transformation['datetime-local'].parse(
                    value,
                    {
                        ...transformation,
                        date: {...transformation.date, useISOString: false}
                    },
                    configuration
                ) as number
                value = parsedValue
            }

            const edgeValueDescription = convertEdgeValueToString(value)
            if (typeof edgeValueDescription === 'string')
                return edgeValueDescription

            const formattedValue: string = utcSecondsToISOString(
                value - new Date(value * 1000).getTimezoneOffset() * 60
            )

            return formattedValue.substring(0, formattedValue.lastIndexOf('.'))
        }}},
        parse: (
            value: Date | number | string,
            {date: {useISOString}}: DataTransformation
        ): number | string => {
            value = normalizeDateRepresentation(value)

            if (typeof value === 'string') {
                /*
                    NOTE: Date time strings without time zone (like native
                    "datetime-local" inputs provide) are interpreted as local
                    time, so the time zone offset of the right point in time
                    is used (also next to daylight saving time changes).
                */
                const parsedDate = Date.parse(value)
                if (isNaN(parsedDate))
                    value = parseFloat(value)
                else
                    value = parsedDate / 1000
            }

            if (isNaN(value))
                value = 0

            if (typeof value === 'number' && !isFinite(value))
                return value

            return useISOString ? utcSecondsToISOString(value) : value
        }
    },

    date: {
        // Converts given date representation into utc iso date time string.
        format: {final: {transform: (
            value: number | string,
            transformation: DataTransformation,
            configuration: DefaultProperties<number | string>
        ): string => {
            if (!transformation.datetime.format?.final.transform)
                throw new Error(
                    'Missing datetime final format transformation ' +
                    'configured. Date formatting depends on it.'
                )

            const formattedValue =
                transformation.datetime.format.final.transform(
                    value, transformation, configuration
                )

            const index = formattedValue.indexOf('T')
            if (index === -1)
                return formattedValue

            return formattedValue.substring(0, index)
        }}},
        /*
            Converts date or strings into unix timestamps (numbers will not be
            changed).
        */
        parse: (
            value: Date | number | string,
            transformation: DataTransformation,
            configuration: DefaultProperties<number | string>
        ): number | string => {
            if (!transformation.datetime.parse)
                throw new Error(
                    'Missing datetime parse transformation configured. ' +
                    'Date parsing depends on it.'
                )

            return transformation.datetime.parse(
                value, transformation, configuration
            )
        },
        useISOString: true
    },
    'date-local': {
        format: {final: {transform: (
            value: number | string,
            transformation: DataTransformation,
            configuration: DefaultProperties<number | string>
        ): string => {
            if (typeof value !== 'number') {
                if (!transformation['datetime-local'].parse)
                    throw new Error(
                        'Missing datetime local parse transformation ' +
                        'configured. Date local formatting depends on it.'
                    )

                // NOTE: Assertion is needed to narrow down the variable type.
                const parsedValue = transformation['datetime-local'].parse(
                    value,
                    {
                        ...transformation,
                        date: {...transformation.date, useISOString: false}
                    },
                    configuration
                ) as number
                value = parsedValue
            }

            const edgeValueDescription = convertEdgeValueToString(value)
            if (typeof edgeValueDescription === 'string')
                return edgeValueDescription

            /*
                NOTE: We need to add timezone offset since we slice time
                afterward (rounding to day).
            */
            value -= new Date(value * 1000).getTimezoneOffset() * 60

            const formattedValue: string = utcSecondsToISOString(value)
            return formattedValue.substring(0, formattedValue.lastIndexOf('T'))
        }}},
        /*
            Converts date or strings into unix timestamps (numbers will not be
            changed) or iso string.
        */
        parse: (
            value: Date | number | string,
            transformation: DataTransformation,
            configuration: DefaultProperties<number | string>
        ): number | string => {
            if (!transformation.datetime.parse)
                throw new Error(
                    'Missing datetime parse transformation configured. ' +
                    'Date local parsing depends on.'
                )

            // NOTE: Assertion is needed to narrow down the variable type.
            const parsedValue = transformation.datetime.parse(
                value,
                {
                    ...transformation,
                    date: {...transformation.date, useISOString: false}
                },
                configuration
            ) as number
            value = parsedValue

            const isRoundedToDay = (value % (24 * 60 ** 2)) === 0
            // NOTE: We need to re-apply sliced time for formatting.
            if (isRoundedToDay)
                value += new Date(value * 1000).getTimezoneOffset() * 60

            if (typeof value === 'number' && !isFinite(value))
                return value

            return transformation.date.useISOString ?
                utcSecondsToISOString(value) :
                value
        },
        type: 'date'
    },

    time: {
        /*
            Converts given date representation into utc iso date time string on
            1/1/1970.
        */
        format: {final: {transform: (
            value: number | string,
            transformation: DataTransformation,
            configuration: DefaultProperties<number | string>
        ): string => {
            if (typeof value !== 'number') {
                if (!transformation.datetime.parse)
                    throw new Error(
                        'Missing datetime parse transformation configured. ' +
                        'Time formatting depends on it.'
                    )

                // NOTE: Assertion is needed to narrow down the variable type.
                const parsedValue = transformation.datetime.parse(
                    value,
                    {
                        ...transformation,
                        date: {...transformation.date, useISOString: false}
                    },
                    configuration
                ) as number
                value = parsedValue
            }

            if (value === Infinity)
                value = 24 * 60 * 60 + 0.999 - 1
            else if (value === -Infinity)
                value = 0
            else if (!isFinite(value))
                return ''

            let formattedValue = utcSecondsToISOString(value)

            const index = formattedValue.indexOf('T')
            if (index === -1)
                return formattedValue

            formattedValue = formattedValue.substring(
                index + 1, formattedValue.length - 1
            )

            if (
                configuration.step &&
                configuration.step >= 60 &&
                (configuration.step % 60) === 0
            )
                return formattedValue.substring(
                    0, formattedValue.lastIndexOf(':')
                )

            return formattedValue
        }}},
        // Converts given date representation normalized parseable format.
        parse: (
            value: Date | number | string,
            {date: {useISOString}}: DataTransformation
        ): number | string => {
            value = normalizeDateRepresentation(value)

            if (typeof value === 'string') {
                const parsedDate: number = Date.parse(value)
                if (isNaN(parsedDate)) {
                    const parsedFloat: number = parseFloat(value.replace(
                        /^([0-9]{2}):([0-9]{2})(:([0-9]{2}(\.[0-9]+)?))?$/,
                        (
                            _match: string,
                            hours: string,
                            minutes: string,
                            secondsSuffix?: string,
                            seconds?: string // ,
                            // _millisecondsSuffix?: string
                        ): string =>
                            String(
                                parseInt(hours) *
                                60 ** 2 +
                                parseInt(minutes) *
                                60 +
                                (
                                    secondsSuffix &&
                                    typeof seconds !== 'undefined' ?
                                        parseFloat(seconds) :
                                        0
                                )
                            )
                    ))

                    value = isNaN(parsedFloat) ? 0 : parsedFloat
                } else
                    value = parsedDate / 1000
            }

            if (isNaN(value))
                value = 0

            if (typeof value === 'number' && !isFinite(value))
                return value

            return useISOString ? utcSecondsToISOString(value) : value
        }
    },
    /*
        NOTE: Daylight saving time should not make a difference since times
        will always be based on zero unix timestamp (1/1/1970) where no
        daylight saving time rule exist.
    */
    'time-local': {
        /*
            Converts given date representation into local iso date time string
            on 1/1/1970.
        */
        format: {final: {transform: (
            value: number | string,
            transformation: DataTransformation,
            configuration: DefaultProperties<number | string>
        ): string => {
            if (typeof value !== 'number') {
                if (!transformation['time-local'].parse)
                    throw new Error(
                        'Missing time local parse transformation ' +
                        'configured. Time local formatting depends on it.'
                    )

                // NOTE: Assertion is needed to narrow down the variable type.
                const parsedValue = transformation['time-local'].parse(
                    value,
                    {
                        ...transformation,
                        date: {...transformation.date, useISOString: false}
                    },
                    configuration
                ) as number
                value = parsedValue
            }

            if (value === Infinity)
                value = 24 * 60 * 60
            else if (value === -Infinity)
                value = 0
            else if (!isFinite(value))
                return ''

            /*
                NOTE: For time without any date information we cannot determine
                a time zone shift since it depends on connected date because of
                political changes and daylight saving periods.

                When transforming time into local time we would have to add
                the local timezone offset like:

                + CURRENT_DATE.getTimezoneOffset() * 60
            */
            const dateTime = new Date(value * 1000)

            const hours: number = dateTime.getHours()
            const minutes: number = dateTime.getMinutes()

            const formattedValue: string = (
                `${hours < 10 ? '0' : ''}${String(hours)}:` +
                `${minutes < 10 ? '0' : ''}${String(minutes)}`
            )

            if (!(
                configuration.step &&
                configuration.step >= 60 &&
                (configuration.step % 60) === 0
            )) {
                const seconds: number = dateTime.getSeconds()

                return (
                    `${formattedValue}:${(seconds < 10) ? '0' : ''}` +
                    String(seconds)
                )
            }

            return formattedValue
        }}},
        /*
            Converts given date representation into unix time stamp while local
            time shift is taken into account.
        */
        parse: (
            value: Date | number | string,
            {date: {useISOString}}: DataTransformation
        ): number | string => {
            value = normalizeDateRepresentation(value)

            if (typeof value === 'string') {
                const parsedDate: number = Date.parse(value)
                if (isNaN(parsedDate)) {
                    const parsedFloat: number = parseFloat(value.replace(
                        /^([0-9]{2}):([0-9]{2})(:([0-9]{2}(\.[0-9]+)?))?$/,
                        (
                            _match: string,
                            hours: string,
                            minutes: string,
                            secondsSuffix?: string,
                            seconds?: string // ,
                            // _millisecondsSuffix?: string
                        ): string => {
                            const zeroDateTime = new Date(0)

                            zeroDateTime.setHours(parseInt(hours))
                            zeroDateTime.setMinutes(parseInt(minutes))
                            if (
                                secondsSuffix && typeof seconds !== 'undefined'
                            )
                                zeroDateTime.setSeconds(parseInt(seconds))

                            return String(zeroDateTime.getTime() / 1000)
                        }
                    ))

                    value = isNaN(parsedFloat) ? 0 : parsedFloat
                } else
                    value = parsedDate / 1000
            }

            if (isNaN(value))
                value = 0

            if (typeof value === 'number' && !isFinite(value))
                return value

            return useISOString ? utcSecondsToISOString(value) : value
        },
        type: 'time'
    },

    float: {
        format: {final: {transform: (
            value: number, {float: {format}}: DataTransformation
        ): string =>
            format ?
                value === Infinity ?
                    'Infinity' :
                    value === -Infinity ?
                        '- Infinity' :
                        (new Intl.NumberFormat(
                            TextInput.locales, format.final.options || {}
                        )).format(value) :
                String(value)
        }},
        parse: (
            value: number | string,
            _transformation: DataTransformation,
            {maximum, minimum}: DefaultProperties<number>
        ): number => {
            if (typeof value === 'string')
                value = parseFloat(normalizeNumberRepresentation(value))

            // Fix sign if possible.
            if (
                typeof minimum === 'number' && minimum >= 0 && value < 0 ||
                typeof maximum === 'number' && maximum <= 0 && value > 0
            )
                value *= -1

            return value
        },
        type: 'text'
    },
    integer: {
        format: {final: {transform: (
            value: number, {integer: {format}}: DataTransformation
        ): string =>
            format ?
                value === Infinity ?
                    'Infinity' :
                    value === -Infinity ?
                        '- Infinity' :
                        (new Intl.NumberFormat(
                            TextInput.locales,
                            {
                                maximumFractionDigits: 0,
                                ...(format.final.options ?? {})
                            }
                        )).format(value) :
                String(value)
        }},
        parse: (
            value: number | string,
            _transformation: DataTransformation,
            {maximum, minimum}: DefaultProperties<number>
        ): number => {
            if (typeof value === 'string')
                value = parseInt(normalizeNumberRepresentation(value))

            // Fix sign if possible.
            if (
                typeof minimum === 'number' && minimum >= 0 && value < 0 ||
                typeof maximum === 'number' && maximum <= 0 && value > 0
            )
                value *= -1

            return value
        },
        type: 'text'
    },
    number: {parse: (value: number | string): number =>
        typeof value === 'number' ? value : parseInt(value)
    }
}
// endregion
export default TRANSFORMER
